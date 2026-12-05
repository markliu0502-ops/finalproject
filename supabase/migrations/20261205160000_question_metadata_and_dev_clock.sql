ALTER TABLE public.daily_questions
  ADD COLUMN title text,
  ADD COLUMN philosophical_concepts text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN counterexample text,
  ADD COLUMN philosophical_perspectives text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN reference_materials text[] NOT NULL DEFAULT ARRAY[]::text[];

UPDATE public.daily_questions
SET
  title = '친구의 새 옷에 어떻게 답할까?',
  scenario = '친구가 새 옷을 입고 ''이거 어때?'' 하고 물었는데, 솔직히 네 취향은 아니야.',
  question_text = '첫마디로 뭐라고 할래?',
  philosophical_concepts = ARRAY['정직', '배려', '관계 속 말하기']::text[],
  counterexample = '친구가 새 옷을 사기 전에 사진을 보내며 의견을 물었다면, 같은 첫마디를 할까?',
  philosophical_perspectives = ARRAY['덕 윤리', '배려 윤리', '의무론']::text[],
  reference_materials = ARRAY[
    'Aristotle, Nicomachean Ethics, Book II (virtue and habit)',
    'Nel Noddings, Caring: A Relational Approach to Ethics and Moral Education',
    'Immanuel Kant, Groundwork of the Metaphysics of Morals'
  ]::text[]
WHERE is_test_question
  AND scenario =
    '친구가 새 옷을 입고 ''이거 어때?'' 하고 물었는데, 솔직히 네 취향은 아니야. 첫마디로 뭐라고 할래?';

UPDATE public.daily_questions
SET title = pg_catalog.left(scenario, 80)
WHERE title IS NULL;

ALTER TABLE public.daily_questions
  ALTER COLUMN title SET NOT NULL,
  ADD CONSTRAINT daily_questions_title_nonempty
    CHECK (pg_catalog.char_length(pg_catalog.btrim(title)) > 0);

CREATE TABLE public.dev_clock_overrides (
  user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  day_offset smallint NOT NULL CHECK (day_offset BETWEEN -30 AND 30),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

ALTER TABLE public.dev_clock_overrides ENABLE ROW LEVEL SECURITY;

CREATE POLICY dev_clock_overrides_select_own
  ON public.dev_clock_overrides FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

GRANT SELECT ON public.dev_clock_overrides TO authenticated;

CREATE FUNCTION public.current_service_date()
RETURNS date
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    (pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date
    + COALESCE(
      (
        SELECT clock.day_offset
        FROM public.dev_clock_overrides AS clock
        WHERE clock.user_id = (SELECT auth.uid())
      ),
      0
    );
$$;

REVOKE ALL ON FUNCTION public.current_service_date()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_service_date() TO authenticated;

DROP POLICY daily_questions_select_published ON public.daily_questions;
CREATE POLICY daily_questions_select_published
  ON public.daily_questions FOR SELECT TO authenticated
  USING (publication_date <= public.current_service_date());

DROP POLICY question_options_select_published ON public.question_options;
CREATE POLICY question_options_select_published
  ON public.question_options FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = question_options.question_id
        AND question.publication_date <= public.current_service_date()
    )
  );

DROP POLICY discussion_sessions_insert_own_published
  ON public.discussion_sessions;
CREATE POLICY discussion_sessions_insert_own_published
  ON public.discussion_sessions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = discussion_sessions.question_id
        AND question.publication_date <= public.current_service_date()
    )
  );

DROP POLICY discussion_sessions_update_own
  ON public.discussion_sessions;
CREATE POLICY discussion_sessions_update_own
  ON public.discussion_sessions FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = discussion_sessions.question_id
        AND question.publication_date <= public.current_service_date()
    )
  );

DROP POLICY daily_statistics_select_published
  ON public.daily_statistics;
CREATE POLICY daily_statistics_select_published
  ON public.daily_statistics FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = daily_statistics.question_id
        AND question.publication_date <= public.current_service_date()
    )
  );

DROP POLICY eponymoi_posts_select_published
  ON public.eponymoi_posts;
CREATE POLICY eponymoi_posts_select_published
  ON public.eponymoi_posts FOR SELECT TO authenticated
  USING (
    published_at <= pg_catalog.now()
    AND EXISTS (
      SELECT 1
      FROM public.daily_questions AS question
      WHERE question.id = eponymoi_posts.question_id
        AND question.publication_date < public.current_service_date()
    )
  );

DROP POLICY perspective_selections_insert_own
  ON public.perspective_selections;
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
      JOIN public.daily_questions AS question
        ON question.id = post.question_id
      WHERE post.id = perspective_selections.selected_post_id
        AND post.question_id = perspective_selections.question_id
        AND post.published_at <= pg_catalog.now()
        AND question.publication_date < public.current_service_date()
    )
  );

DROP POLICY perspective_selections_update_own
  ON public.perspective_selections;
CREATE POLICY perspective_selections_update_own
  ON public.perspective_selections FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.discussion_sessions AS session
      WHERE session.id = perspective_selections.discussion_session_id
        AND session.user_id = (SELECT auth.uid())
    )
  )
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
      JOIN public.daily_questions AS question
        ON question.id = post.question_id
      WHERE post.id = perspective_selections.selected_post_id
        AND post.question_id = perspective_selections.question_id
        AND post.published_at <= pg_catalog.now()
        AND question.publication_date < public.current_service_date()
    )
  );

DROP POLICY onboarding_responses_insert_first_visit
  ON public.onboarding_responses;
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
          public.current_service_date() - 1
    )
  );
