BEGIN;
DROP POLICY perspective_selections_insert_own
  ON public.perspective_selections;
DROP POLICY perspective_selections_update_own
  ON public.perspective_selections;

CREATE POLICY perspective_selections_insert_own
  ON public.perspective_selections FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.discussion_sessions AS session
      JOIN public.daily_questions AS question
        ON question.id = session.question_id
      WHERE session.id = perspective_selections.discussion_session_id
        AND session.user_id = (SELECT auth.uid())
        AND session.question_id = perspective_selections.question_id
        AND session.completed_at IS NULL
        AND (
          question.publication_date < public.current_service_date()
          OR (question.publication_date = public.current_service_date()
              AND perspective_selections.selection_mode = 'reference')
        )
    )
    AND (
      (
        perspective_selections.selection_mode = 'reference'
        AND perspective_selections.selected_post_id IS NULL
      )
      OR (
        perspective_selections.selection_mode = 'community'
        AND perspective_selections.selected_post_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.eponymoi_posts AS post
          WHERE post.id = perspective_selections.selected_post_id
            AND post.question_id = perspective_selections.question_id
            AND post.published_at <= pg_catalog.now()
            AND NOT EXISTS (
              SELECT 1
              FROM public.discussion_results AS own_result
              WHERE own_result.id = post.source_result_id
                AND own_result.user_id = (SELECT auth.uid())
            )
        )
      )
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
      JOIN public.daily_questions AS question
        ON question.id = session.question_id
      WHERE session.id = perspective_selections.discussion_session_id
        AND session.user_id = (SELECT auth.uid())
        AND session.question_id = perspective_selections.question_id
        AND session.completed_at IS NULL
        AND (
          question.publication_date < public.current_service_date()
          OR (question.publication_date = public.current_service_date()
              AND perspective_selections.selection_mode = 'reference')
        )
    )
    AND (
      (
        perspective_selections.selection_mode = 'reference'
        AND perspective_selections.selected_post_id IS NULL
      )
      OR (
        perspective_selections.selection_mode = 'community'
        AND perspective_selections.selected_post_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.eponymoi_posts AS post
          WHERE post.id = perspective_selections.selected_post_id
            AND post.question_id = perspective_selections.question_id
            AND post.published_at <= pg_catalog.now()
            AND NOT EXISTS (
              SELECT 1
              FROM public.discussion_results AS own_result
              WHERE own_result.id = post.source_result_id
                AND own_result.user_id = (SELECT auth.uid())
            )
        )
      )
    )
  );

COMMIT;
