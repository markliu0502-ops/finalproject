CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  display_name text,
  has_completed_onboarding boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.daily_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(scenario)) > 0),
  question_text text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(question_text)) > 0),
  is_test_question boolean NOT NULL DEFAULT false,
  publication_date date NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.question_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES public.daily_questions (id) ON DELETE CASCADE,
  option_text text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(option_text)) > 0),
  display_order integer NOT NULL CHECK (display_order > 0),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (question_id, display_order),
  UNIQUE (question_id, option_text),
  UNIQUE (id, question_id)
);

CREATE TABLE public.discussion_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.daily_questions (id) ON DELETE RESTRICT,
  current_step smallint NOT NULL DEFAULT 1 CHECK (current_step BETWEEN 1 AND 6),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  completed_at timestamptz,
  CHECK (completed_at IS NULL OR current_step = 6),
  UNIQUE (id, question_id),
  UNIQUE (id, user_id, question_id)
);

CREATE TABLE public.discussion_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discussion_session_id uuid NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.daily_questions (id) ON DELETE RESTRICT,
  initial_option_id uuid,
  initial_reason text,
  provisional_option_id uuid,
  provisional_reason text,
  public_statement text,
  statistics_consent boolean NOT NULL DEFAULT false,
  publication_consent boolean NOT NULL DEFAULT false,
  final_option_id uuid,
  final_statement text,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (discussion_session_id, user_id, question_id)
    REFERENCES public.discussion_sessions (id, user_id, question_id)
    ON DELETE CASCADE,
  FOREIGN KEY (initial_option_id, question_id)
    REFERENCES public.question_options (id, question_id)
    ON DELETE RESTRICT,
  FOREIGN KEY (provisional_option_id, question_id)
    REFERENCES public.question_options (id, question_id)
    ON DELETE RESTRICT,
  FOREIGN KEY (final_option_id, question_id)
    REFERENCES public.question_options (id, question_id)
    ON DELETE RESTRICT,
  CHECK (public_statement IS NULL OR pg_catalog.char_length(pg_catalog.btrim(public_statement)) > 0),
  CHECK (final_statement IS NULL OR pg_catalog.char_length(pg_catalog.btrim(final_statement)) > 0),
  CHECK (
    NOT publication_consent
    OR (
      public_statement IS NOT NULL
      AND provisional_option_id IS NOT NULL
    )
  ),
  UNIQUE (id, question_id),
  UNIQUE (id, user_id)
);

CREATE TABLE public.conversation_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  discussion_session_id uuid NOT NULL REFERENCES public.discussion_sessions (id) ON DELETE CASCADE,
  message_order integer NOT NULL CHECK (message_order > 0),
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(content)) > 0),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (discussion_session_id, message_order)
);

CREATE TABLE public.daily_statistics (
  question_id uuid NOT NULL,
  option_id uuid NOT NULL,
  response_count bigint NOT NULL DEFAULT 0 CHECK (response_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (question_id, option_id),
  FOREIGN KEY (option_id, question_id)
    REFERENCES public.question_options (id, question_id)
    ON DELETE CASCADE
);

CREATE TABLE public.eponymoi_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL,
  source_result_id uuid NOT NULL UNIQUE,
  option_id uuid NOT NULL,
  keywords text[] NOT NULL DEFAULT ARRAY[]::text[],
  public_statement text NOT NULL CHECK (pg_catalog.char_length(pg_catalog.btrim(public_statement)) > 0),
  published_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (source_result_id, question_id)
    REFERENCES public.discussion_results (id, question_id)
    ON DELETE CASCADE,
  FOREIGN KEY (option_id, question_id)
    REFERENCES public.question_options (id, question_id)
    ON DELETE RESTRICT,
  UNIQUE (id, question_id)
);

CREATE TABLE public.perspective_selections (
  discussion_session_id uuid PRIMARY KEY,
  question_id uuid NOT NULL,
  selected_post_id uuid NOT NULL,
  selected_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (discussion_session_id, question_id)
    REFERENCES public.discussion_sessions (id, question_id)
    ON DELETE CASCADE,
  FOREIGN KEY (selected_post_id, question_id)
    REFERENCES public.eponymoi_posts (id, question_id)
    ON DELETE CASCADE
);

CREATE TABLE public.onboarding_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.daily_questions (id) ON DELETE RESTRICT,
  option_id uuid NOT NULL,
  selected_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (option_id, question_id)
    REFERENCES public.question_options (id, question_id)
    ON DELETE RESTRICT,
  UNIQUE (user_id, question_id)
);

CREATE TABLE public.thought_bricks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  discussion_result_id uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  FOREIGN KEY (discussion_result_id, user_id)
    REFERENCES public.discussion_results (id, user_id)
    ON DELETE CASCADE
);

CREATE INDEX discussion_sessions_user_question_idx
  ON public.discussion_sessions (user_id, question_id, created_at DESC);

CREATE INDEX discussion_results_user_question_idx
  ON public.discussion_results (user_id, question_id);

CREATE INDEX eponymoi_posts_feed_idx
  ON public.eponymoi_posts (question_id, published_at DESC);

CREATE INDEX perspective_selections_selected_post_idx
  ON public.perspective_selections (selected_post_id);

CREATE INDEX thought_bricks_user_created_idx
  ON public.thought_bricks (user_id, created_at DESC);

CREATE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    NULLIF(NEW.raw_user_meta_data ->> 'display_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.sync_daily_statistics()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.statistics_consent AND OLD.initial_option_id IS NOT NULL THEN
      UPDATE public.daily_statistics
      SET response_count = response_count - 1,
          updated_at = pg_catalog.now()
      WHERE question_id = OLD.question_id
        AND option_id = OLD.initial_option_id
        AND response_count > 0;

      DELETE FROM public.daily_statistics
      WHERE question_id = OLD.question_id
        AND option_id = OLD.initial_option_id
        AND response_count = 0;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.statistics_consent AND NEW.initial_option_id IS NOT NULL THEN
      INSERT INTO public.daily_statistics (question_id, option_id, response_count)
      VALUES (NEW.question_id, NEW.initial_option_id, 1)
      ON CONFLICT (question_id, option_id)
      DO UPDATE SET
        response_count = public.daily_statistics.response_count + 1,
        updated_at = pg_catalog.now();
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.statistics_consent
    AND OLD.initial_option_id IS NOT NULL
    AND (
      NOT NEW.statistics_consent
      OR NEW.initial_option_id IS DISTINCT FROM OLD.initial_option_id
      OR NEW.question_id IS DISTINCT FROM OLD.question_id
    )
  THEN
    UPDATE public.daily_statistics
    SET response_count = response_count - 1,
        updated_at = pg_catalog.now()
    WHERE question_id = OLD.question_id
      AND option_id = OLD.initial_option_id
      AND response_count > 0;

    DELETE FROM public.daily_statistics
    WHERE question_id = OLD.question_id
      AND option_id = OLD.initial_option_id
      AND response_count = 0;
  END IF;

  IF NEW.statistics_consent
    AND NEW.initial_option_id IS NOT NULL
    AND (
      NOT OLD.statistics_consent
      OR NEW.initial_option_id IS DISTINCT FROM OLD.initial_option_id
      OR NEW.question_id IS DISTINCT FROM OLD.question_id
    )
  THEN
    INSERT INTO public.daily_statistics (question_id, option_id, response_count)
    VALUES (NEW.question_id, NEW.initial_option_id, 1)
    ON CONFLICT (question_id, option_id)
    DO UPDATE SET
      response_count = public.daily_statistics.response_count + 1,
      updated_at = pg_catalog.now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE FUNCTION public.validate_eponymoi_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  source_result record;
BEGIN
  SELECT publication_consent, public_statement, provisional_option_id
  INTO source_result
  FROM public.discussion_results
  WHERE id = NEW.source_result_id
    AND question_id = NEW.question_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'A post requires publication consent from its source result'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT source_result.publication_consent THEN
    RAISE EXCEPTION 'A post requires publication consent from its source result'
      USING ERRCODE = 'check_violation';
  END IF;

  IF source_result.public_statement IS DISTINCT FROM NEW.public_statement
    OR source_result.provisional_option_id IS DISTINCT FROM NEW.option_id
  THEN
    RAISE EXCEPTION 'A post must match the approved public statement and provisional option'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE FUNCTION public.remove_unapproved_eponymoi_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.publication_consent
    AND (
      NOT NEW.publication_consent
      OR OLD.public_statement IS DISTINCT FROM NEW.public_statement
      OR OLD.provisional_option_id IS DISTINCT FROM NEW.provisional_option_id
    )
  THEN
    DELETE FROM public.eponymoi_posts
    WHERE source_result_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER daily_questions_set_updated_at
  BEFORE UPDATE ON public.daily_questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER discussion_sessions_set_updated_at
  BEFORE UPDATE ON public.discussion_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER discussion_results_set_updated_at
  BEFORE UPDATE ON public.discussion_results
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER discussion_results_sync_daily_statistics
  AFTER INSERT OR UPDATE OR DELETE ON public.discussion_results
  FOR EACH ROW EXECUTE FUNCTION public.sync_daily_statistics();

CREATE TRIGGER discussion_results_remove_unapproved_post
  AFTER UPDATE OF publication_consent, public_statement, provisional_option_id
  ON public.discussion_results
  FOR EACH ROW EXECUTE FUNCTION public.remove_unapproved_eponymoi_post();

CREATE TRIGGER eponymoi_posts_validate_consent
  BEFORE INSERT OR UPDATE ON public.eponymoi_posts
  FOR EACH ROW EXECUTE FUNCTION public.validate_eponymoi_post();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discussion_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discussion_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_statistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eponymoi_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perspective_selections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.thought_bricks ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_select_own
  ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY profiles_update_own
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY daily_questions_select_published
  ON public.daily_questions FOR SELECT TO authenticated
  USING (publication_date <= ((pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date));

CREATE POLICY question_options_select_published
  ON public.question_options FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = question_options.question_id
        AND question.publication_date <= ((pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date)
    )
  );

CREATE POLICY discussion_sessions_select_own
  ON public.discussion_sessions FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY discussion_sessions_insert_own_published
  ON public.discussion_sessions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = discussion_sessions.question_id
        AND question.publication_date <= ((pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date)
    )
  );

CREATE POLICY discussion_sessions_update_own
  ON public.discussion_sessions FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = discussion_sessions.question_id
        AND question.publication_date <= ((pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date)
    )
  );

CREATE POLICY discussion_sessions_delete_own
  ON public.discussion_sessions FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY discussion_results_manage_own
  ON public.discussion_results FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.discussion_sessions AS session
      WHERE session.id = discussion_results.discussion_session_id
        AND session.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY conversation_messages_manage_own
  ON public.conversation_messages FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.discussion_sessions AS session
      WHERE session.id = conversation_messages.discussion_session_id
        AND session.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.discussion_sessions AS session
      WHERE session.id = conversation_messages.discussion_session_id
        AND session.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY daily_statistics_select_published
  ON public.daily_statistics FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = daily_statistics.question_id
        AND question.publication_date <= ((pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date)
    )
  );

CREATE POLICY eponymoi_posts_select_published
  ON public.eponymoi_posts FOR SELECT TO authenticated
  USING (
    published_at <= pg_catalog.now()
    AND EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = eponymoi_posts.question_id
        AND question.publication_date <
          ((pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date)
    )
  );

CREATE POLICY eponymoi_posts_insert_own_consented
  ON public.eponymoi_posts FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.discussion_results AS result
      JOIN public.discussion_sessions AS session
        ON session.id = result.discussion_session_id
      WHERE result.id = eponymoi_posts.source_result_id
        AND result.user_id = (SELECT auth.uid())
        AND session.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY eponymoi_posts_update_own_consented
  ON public.eponymoi_posts FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.discussion_results AS result
      JOIN public.discussion_sessions AS session
        ON session.id = result.discussion_session_id
      WHERE result.id = eponymoi_posts.source_result_id
        AND result.user_id = (SELECT auth.uid())
        AND session.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.discussion_results AS result
      JOIN public.discussion_sessions AS session
        ON session.id = result.discussion_session_id
      WHERE result.id = eponymoi_posts.source_result_id
        AND result.user_id = (SELECT auth.uid())
        AND session.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY eponymoi_posts_delete_own
  ON public.eponymoi_posts FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.discussion_results AS result
      JOIN public.discussion_sessions AS session
        ON session.id = result.discussion_session_id
      WHERE result.id = eponymoi_posts.source_result_id
        AND result.user_id = (SELECT auth.uid())
        AND session.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY perspective_selections_select_own
  ON public.perspective_selections FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.discussion_sessions AS session
      WHERE session.id = perspective_selections.discussion_session_id
        AND session.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY perspective_selections_insert_own
  ON public.perspective_selections FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.discussion_sessions AS session
      WHERE session.id = perspective_selections.discussion_session_id
        AND session.user_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1
      FROM public.eponymoi_posts AS post
      WHERE post.id = perspective_selections.selected_post_id
        AND post.published_at <= pg_catalog.now()
    )
  );

CREATE POLICY onboarding_responses_select_own
  ON public.onboarding_responses FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY onboarding_responses_insert_first_visit
  ON public.onboarding_responses FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS profile
      WHERE profile.id = onboarding_responses.user_id
        AND NOT profile.has_completed_onboarding
    )
    AND EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = onboarding_responses.question_id
        AND question.publication_date =
          ((pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date - 1)
    )
  );

CREATE POLICY thought_bricks_select_own
  ON public.thought_bricks FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY thought_bricks_insert_completed_result
  ON public.thought_bricks FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.discussion_results AS result
      JOIN public.discussion_sessions AS session
        ON session.id = result.discussion_session_id
      WHERE result.id = thought_bricks.discussion_result_id
        AND result.user_id = (SELECT auth.uid())
        AND session.user_id = (SELECT auth.uid())
        AND session.completed_at IS NOT NULL
        AND result.final_option_id IS NOT NULL
        AND result.final_statement IS NOT NULL
    )
  );

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.daily_questions, public.question_options TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.discussion_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.discussion_results TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversation_messages TO authenticated;
GRANT SELECT ON public.daily_statistics TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.eponymoi_posts TO authenticated;
GRANT SELECT, INSERT ON public.perspective_selections TO authenticated;
GRANT SELECT, INSERT ON public.onboarding_responses TO authenticated;
GRANT SELECT, INSERT ON public.thought_bricks TO authenticated;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_daily_statistics() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_eponymoi_post() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.remove_unapproved_eponymoi_post() FROM PUBLIC, anon, authenticated;
