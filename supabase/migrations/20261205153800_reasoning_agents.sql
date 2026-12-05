ALTER TABLE public.discussion_results
  ADD COLUMN public_reason text,
  ADD COLUMN reason_publication_consent boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT discussion_results_public_reason_nonempty
    CHECK (
      public_reason IS NULL
      OR pg_catalog.char_length(pg_catalog.btrim(public_reason)) > 0
    ),
  ADD CONSTRAINT discussion_results_public_reason_requires_consent
    CHECK (
      NOT reason_publication_consent
      OR (
        publication_consent
        AND public_reason IS NOT NULL
      )
    );

ALTER TABLE public.eponymoi_posts
  ADD COLUMN public_reason text,
  ADD COLUMN reason_publication_consent boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT eponymoi_posts_public_reason_nonempty
    CHECK (
      public_reason IS NULL
      OR pg_catalog.char_length(pg_catalog.btrim(public_reason)) > 0
    ),
  ADD CONSTRAINT eponymoi_posts_public_reason_requires_consent
    CHECK (
      (
        reason_publication_consent
        AND public_reason IS NOT NULL
      )
      OR (
        NOT reason_publication_consent
        AND public_reason IS NULL
      )
    );

CREATE OR REPLACE FUNCTION public.validate_eponymoi_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  source_result record;
BEGIN
  SELECT
    publication_consent,
    public_statement,
    provisional_option_id,
    reason_publication_consent,
    public_reason
  INTO source_result
  FROM public.discussion_results
  WHERE id = NEW.source_result_id
    AND question_id = NEW.question_id;

  IF NOT FOUND OR NOT source_result.publication_consent THEN
    RAISE EXCEPTION 'A post requires publication consent from its source result'
      USING ERRCODE = 'check_violation';
  END IF;

  IF source_result.public_statement IS DISTINCT FROM NEW.public_statement
    OR source_result.provisional_option_id IS DISTINCT FROM NEW.option_id
  THEN
    RAISE EXCEPTION 'A post must match the approved public statement and provisional option'
      USING ERRCODE = 'check_violation';
  END IF;

  IF source_result.reason_publication_consent IS DISTINCT FROM NEW.reason_publication_consent
    OR source_result.public_reason IS DISTINCT FROM NEW.public_reason
  THEN
    RAISE EXCEPTION 'A post must match the separately approved public reason'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_unapproved_eponymoi_post()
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
      OR OLD.reason_publication_consent IS DISTINCT FROM NEW.reason_publication_consent
      OR OLD.public_reason IS DISTINCT FROM NEW.public_reason
    )
  THEN
    DELETE FROM public.eponymoi_posts
    WHERE source_result_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER discussion_results_remove_unapproved_post
  ON public.discussion_results;

CREATE TRIGGER discussion_results_remove_unapproved_post
  AFTER UPDATE OF
    publication_consent,
    public_statement,
    provisional_option_id,
    reason_publication_consent,
    public_reason
  ON public.discussion_results
  FOR EACH ROW EXECUTE FUNCTION public.remove_unapproved_eponymoi_post();

CREATE UNIQUE INDEX discussion_sessions_one_active_per_question_idx
  ON public.discussion_sessions (user_id, question_id)
  WHERE completed_at IS NULL;

ALTER TABLE public.chat_sessions
  DROP CONSTRAINT chat_sessions_user_id_key,
  ADD COLUMN discussion_session_id uuid
    REFERENCES public.discussion_sessions (id)
    ON DELETE SET NULL;

CREATE UNIQUE INDEX chat_sessions_one_general_per_user_idx
  ON public.chat_sessions (user_id)
  WHERE discussion_session_id IS NULL;

CREATE UNIQUE INDEX chat_sessions_one_per_discussion_idx
  ON public.chat_sessions (discussion_session_id)
  WHERE discussion_session_id IS NOT NULL;

DROP POLICY chat_sessions_insert_own ON public.chat_sessions;

CREATE POLICY chat_sessions_insert_own
  ON public.chat_sessions FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (
      discussion_session_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.discussion_sessions AS discussion
        WHERE discussion.id = chat_sessions.discussion_session_id
          AND discussion.user_id = (SELECT auth.uid())
      )
    )
  );

CREATE POLICY chat_sessions_update_own
  ON public.chat_sessions FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (
      discussion_session_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.discussion_sessions AS discussion
        WHERE discussion.id = chat_sessions.discussion_session_id
          AND discussion.user_id = (SELECT auth.uid())
      )
    )
  );

GRANT UPDATE ON public.chat_sessions TO authenticated;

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
      WHERE post.id = perspective_selections.selected_post_id
        AND post.question_id = perspective_selections.question_id
        AND post.public_reason IS NOT NULL
        AND post.reason_publication_consent
        AND post.published_at <= pg_catalog.now()
    )
  );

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
      WHERE post.id = perspective_selections.selected_post_id
        AND post.question_id = perspective_selections.question_id
        AND post.public_reason IS NOT NULL
        AND post.reason_publication_consent
        AND post.published_at <= pg_catalog.now()
    )
  );

GRANT UPDATE ON public.perspective_selections TO authenticated;

DO $$
DECLARE
  today_in_seoul date :=
    (pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date;
BEGIN
  INSERT INTO public.daily_questions (
    scenario,
    question_text,
    is_test_question,
    publication_date
  )
  VALUES (
    '친구가 새 옷을 입고 ''이거 어때?'' 하고 물었는데, 솔직히 네 취향은 아니야. 첫마디로 뭐라고 할래?',
    '친구가 새 옷을 입고 ''이거 어때?'' 하고 물었는데, 솔직히 네 취향은 아니야. 첫마디로 뭐라고 할래?',
    true,
    today_in_seoul
  )
  ON CONFLICT (publication_date) DO NOTHING;

  INSERT INTO public.question_options (question_id, option_text, display_order)
  SELECT question.id, option.option_text, option.display_order
  FROM public.daily_questions AS question
  CROSS JOIN (
    VALUES
      ('예쁘다고 말할래.', 1),
      ('솔직하게 내 취향은 아니라고 말할래.', 2),
      ('직접적인 평가를 피할래.', 3),
      ('상황에 따라 다를 것 같아.', 4)
  ) AS option(option_text, display_order)
  WHERE question.publication_date = today_in_seoul
    AND question.question_text =
      '친구가 새 옷을 입고 ''이거 어때?'' 하고 물었는데, 솔직히 네 취향은 아니야. 첫마디로 뭐라고 할래?'
  ON CONFLICT (question_id, display_order) DO NOTHING;
END;
$$;
