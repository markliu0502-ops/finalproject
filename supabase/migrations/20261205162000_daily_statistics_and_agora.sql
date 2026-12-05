ALTER TABLE public.profiles
  ADD COLUMN is_demo boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.guard_profile_demo_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.is_demo IS DISTINCT FROM OLD.is_demo
    AND COALESCE(auth.role(), '') <> 'service_role'
  THEN
    RAISE EXCEPTION 'Only an administrator can change demo account status'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_guard_demo_status
  BEFORE UPDATE OF is_demo ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_demo_status();

REVOKE ALL ON FUNCTION public.guard_profile_demo_status()
  FROM PUBLIC, anon, authenticated;

ALTER TABLE public.discussion_results
  ADD COLUMN provisional_completed_at timestamptz;

UPDATE public.discussion_results
SET provisional_completed_at = updated_at
WHERE provisional_option_id IS NOT NULL;

CREATE FUNCTION public.capture_provisional_completion_time()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.provisional_completed_at :=
      CASE
        WHEN NEW.provisional_option_id IS NULL THEN NULL
        ELSE pg_catalog.now()
      END;
  ELSIF OLD.provisional_completed_at IS NOT NULL THEN
    NEW.provisional_completed_at := OLD.provisional_completed_at;
  ELSIF NEW.provisional_option_id IS NOT NULL THEN
    NEW.provisional_completed_at := pg_catalog.now();
  ELSE
    NEW.provisional_completed_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER discussion_results_capture_provisional_completion
  BEFORE INSERT OR UPDATE ON public.discussion_results
  FOR EACH ROW EXECUTE FUNCTION public.capture_provisional_completion_time();

REVOKE ALL ON FUNCTION public.capture_provisional_completion_time()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER discussion_results_sync_daily_statistics
  ON public.discussion_results;
DROP FUNCTION public.sync_daily_statistics();

ALTER TABLE public.daily_statistics
  DROP CONSTRAINT daily_statistics_pkey,
  ADD COLUMN data_scope text NOT NULL DEFAULT 'community'
    CHECK (data_scope IN ('community', 'demo')),
  ADD COLUMN respondent_count bigint NOT NULL DEFAULT 0
    CHECK (respondent_count >= 0),
  ADD COLUMN response_percentage numeric(7, 4) NOT NULL DEFAULT 0
    CHECK (response_percentage BETWEEN 0 AND 100),
  ADD CONSTRAINT daily_statistics_pkey
    PRIMARY KEY (question_id, option_id, data_scope);

DELETE FROM public.daily_statistics;

CREATE TABLE public.daily_statistics_runs (
  question_id uuid NOT NULL
    REFERENCES public.daily_questions (id) ON DELETE CASCADE,
  data_scope text NOT NULL CHECK (data_scope IN ('community', 'demo')),
  respondent_count bigint NOT NULL DEFAULT 0 CHECK (respondent_count >= 0),
  distribution_public boolean NOT NULL DEFAULT false,
  aggregated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (question_id, data_scope)
);

ALTER TABLE public.daily_statistics_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY daily_statistics_runs_select_community
  ON public.daily_statistics_runs FOR SELECT TO authenticated
  USING (
    data_scope = 'community'
    AND EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = daily_statistics_runs.question_id
        AND question.publication_date < public.current_service_date()
    )
  );

DROP POLICY daily_statistics_select_published
  ON public.daily_statistics;

CREATE POLICY daily_statistics_select_published
  ON public.daily_statistics FOR SELECT TO authenticated
  USING (
    data_scope = 'community'
    AND EXISTS (
      SELECT 1
      FROM public.daily_statistics_runs AS run
      JOIN public.daily_questions AS question
        ON question.id = run.question_id
      WHERE run.question_id = daily_statistics.question_id
        AND run.data_scope = 'community'
        AND run.distribution_public
        AND question.publication_date < public.current_service_date()
    )
  );

GRANT SELECT ON public.daily_statistics_runs TO authenticated;
GRANT SELECT, UPDATE ON public.profiles TO service_role;
GRANT SELECT ON
  public.daily_questions,
  public.question_options,
  public.discussion_results,
  public.daily_statistics,
  public.daily_statistics_runs
TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.eponymoi_posts TO service_role;

DROP POLICY eponymoi_posts_insert_own_consented
  ON public.eponymoi_posts;
DROP POLICY eponymoi_posts_update_own_consented
  ON public.eponymoi_posts;
REVOKE INSERT, UPDATE ON public.eponymoi_posts FROM authenticated;

CREATE FUNCTION public.validate_eponymoi_keywords()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.unnest(NEW.keywords) AS item(keyword)
    WHERE pg_catalog.strpos(NEW.public_statement, item.keyword) = 0
  ) THEN
    RAISE EXCEPTION 'Eponymoi keywords must be copied from the approved public statement'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER eponymoi_posts_validate_keywords
  BEFORE INSERT OR UPDATE ON public.eponymoi_posts
  FOR EACH ROW EXECUTE FUNCTION public.validate_eponymoi_keywords();

REVOKE ALL ON FUNCTION public.validate_eponymoi_keywords()
  FROM PUBLIC, anon, authenticated;

CREATE INDEX discussion_results_question_provisional_idx
  ON public.discussion_results (question_id, provisional_completed_at)
  WHERE provisional_option_id IS NOT NULL;

CREATE FUNCTION public.aggregate_daily_statistics(
  p_question_id uuid,
  p_service_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_publication_date date;
  v_next_day_start timestamptz;
  v_lock_key bigint;
  v_already_aggregated boolean;
  v_aggregated_at timestamptz;
BEGIN
  SELECT question.publication_date
  INTO v_publication_date
  FROM public.daily_questions AS question
  WHERE question.id = p_question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Question not found'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF v_publication_date >= p_service_date THEN
    RAISE EXCEPTION 'Question statistics are not ready for publication'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.question_options AS option
    WHERE option.question_id = p_question_id
  ) THEN
    RAISE EXCEPTION 'Question has no registered options'
      USING ERRCODE = 'check_violation';
  END IF;

  v_lock_key := pg_catalog.hashtextextended(p_question_id::text, 0);
  PERFORM pg_catalog.pg_advisory_xact_lock(v_lock_key);

  SELECT
    pg_catalog.count(*) = 2,
    pg_catalog.max(run.aggregated_at)
  INTO v_already_aggregated, v_aggregated_at
  FROM public.daily_statistics_runs AS run
  WHERE run.question_id = p_question_id;

  IF v_already_aggregated THEN
    RETURN pg_catalog.jsonb_build_object(
      'questionId', p_question_id,
      'aggregatedAt', v_aggregated_at,
      'cached', true
    );
  END IF;

  DELETE FROM public.daily_statistics
  WHERE question_id = p_question_id;
  DELETE FROM public.daily_statistics_runs
  WHERE question_id = p_question_id;

  v_next_day_start :=
    ((v_publication_date + 1)::timestamp AT TIME ZONE 'Asia/Seoul');

  WITH ranked_results AS (
    SELECT
      result.user_id,
      result.provisional_option_id,
      result.statistics_consent,
      profile.is_demo,
      pg_catalog.row_number() OVER (
        PARTITION BY result.user_id
        ORDER BY result.provisional_completed_at DESC, result.id DESC
      ) AS participant_rank
    FROM public.discussion_results AS result
    JOIN public.discussion_sessions AS session
      ON session.id = result.discussion_session_id
    JOIN public.profiles AS profile
      ON profile.id = result.user_id
    WHERE result.question_id = p_question_id
      AND session.current_step >= 4
      AND result.provisional_option_id IS NOT NULL
      AND result.provisional_completed_at IS NOT NULL
      AND result.provisional_completed_at < v_next_day_start
  ),
  eligible_results AS (
    SELECT
      CASE WHEN ranked.is_demo THEN 'demo' ELSE 'community' END AS data_scope,
      ranked.provisional_option_id AS option_id
    FROM ranked_results AS ranked
    WHERE ranked.participant_rank = 1
      AND ranked.statistics_consent
  ),
  option_counts AS (
    SELECT
      eligible.data_scope,
      eligible.option_id,
      pg_catalog.count(*)::bigint AS response_count
    FROM eligible_results AS eligible
    GROUP BY eligible.data_scope, eligible.option_id
  ),
  scope_totals AS (
    SELECT
      eligible.data_scope,
      pg_catalog.count(*)::bigint AS respondent_count
    FROM eligible_results AS eligible
    GROUP BY eligible.data_scope
  ),
  scopes AS (
    SELECT 'community'::text AS data_scope
    UNION ALL
    SELECT 'demo'::text AS data_scope
  )
  INSERT INTO public.daily_statistics (
    question_id,
    option_id,
    data_scope,
    response_count,
    respondent_count,
    response_percentage,
    updated_at
  )
  SELECT
    p_question_id,
    option.id,
    scopes.data_scope,
    COALESCE(option_counts.response_count, 0),
    COALESCE(scope_totals.respondent_count, 0),
    CASE
      WHEN COALESCE(scope_totals.respondent_count, 0) = 0 THEN 0
      ELSE pg_catalog.round(
        COALESCE(option_counts.response_count, 0)::numeric * 100
          / scope_totals.respondent_count,
        4
      )
    END,
    pg_catalog.now()
  FROM public.question_options AS option
  CROSS JOIN scopes
  LEFT JOIN option_counts
    ON option_counts.option_id = option.id
    AND option_counts.data_scope = scopes.data_scope
  LEFT JOIN scope_totals
    ON scope_totals.data_scope = scopes.data_scope
  WHERE option.question_id = p_question_id;

  -- Hide the full distribution when any non-empty choice group is too small.
  INSERT INTO public.daily_statistics_runs (
    question_id,
    data_scope,
    respondent_count,
    distribution_public
  )
  SELECT
    p_question_id,
    statistics.data_scope,
    pg_catalog.max(statistics.respondent_count),
    statistics.data_scope = 'community'
      AND pg_catalog.max(statistics.respondent_count) >= 5
      AND pg_catalog.bool_and(
        statistics.response_count = 0 OR statistics.response_count >= 5
      )
  FROM public.daily_statistics AS statistics
  WHERE statistics.question_id = p_question_id
  GROUP BY statistics.data_scope;

  SELECT pg_catalog.max(run.aggregated_at)
  INTO v_aggregated_at
  FROM public.daily_statistics_runs AS run
  WHERE run.question_id = p_question_id;

  RETURN pg_catalog.jsonb_build_object(
    'questionId', p_question_id,
    'aggregatedAt', v_aggregated_at,
    'cached', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aggregate_daily_statistics(uuid, date)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aggregate_daily_statistics(uuid, date)
  TO service_role;
