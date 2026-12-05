INSERT INTO public.thought_bricks (user_id, discussion_result_id)
SELECT result.user_id, result.id
FROM public.discussion_results AS result
JOIN public.discussion_sessions AS session
  ON session.id = result.discussion_session_id
 AND session.user_id = result.user_id
WHERE session.completed_at IS NOT NULL
  AND result.final_statement IS NOT NULL
  AND pg_catalog.char_length(pg_catalog.btrim(result.final_statement)) > 0
ON CONFLICT (discussion_result_id) DO NOTHING;

CREATE FUNCTION public.complete_discussion(
  p_discussion_session_id uuid,
  p_option_id uuid,
  p_statement text
)
RETURNS TABLE (
  result_completed_at timestamptz,
  result_brick_id uuid,
  result_brick_created_at timestamptz,
  brick_added boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_question_id uuid;
  v_existing_completed_at timestamptz;
  v_completed_at timestamptz;
  v_result_id uuid;
  v_brick_id uuid;
  v_brick_created_at timestamptz;
  v_rows_inserted bigint;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_statement IS NULL
    OR pg_catalog.char_length(pg_catalog.btrim(p_statement)) = 0
    OR pg_catalog.char_length(pg_catalog.btrim(p_statement)) > 1000
  THEN
    RAISE EXCEPTION 'Final thought is invalid'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT session.question_id, session.completed_at
  INTO v_question_id, v_existing_completed_at
  FROM public.discussion_sessions AS session
  WHERE session.id = p_discussion_session_id
    AND session.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Discussion not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  SELECT result.id
  INTO v_result_id
  FROM public.discussion_results AS result
  WHERE result.discussion_session_id = p_discussion_session_id
    AND result.user_id = v_user_id
    AND result.question_id = v_question_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Discussion result not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.question_options AS option
    WHERE option.id = p_option_id
      AND option.question_id = v_question_id
  ) THEN
    RAISE EXCEPTION 'Final option does not belong to this question'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.discussion_results AS result
    WHERE result.id = v_result_id
      AND result.initial_option_id IS NOT NULL
      AND pg_catalog.char_length(pg_catalog.btrim(result.initial_reason)) > 0
      AND result.provisional_option_id IS NOT NULL
      AND pg_catalog.char_length(pg_catalog.btrim(result.provisional_reason)) > 0
      AND pg_catalog.char_length(pg_catalog.btrim(result.reflection_note)) > 0
      AND pg_catalog.char_length(pg_catalog.btrim(result.reflection_draft)) > 0
      AND pg_catalog.char_length(pg_catalog.btrim(result.comparison_commonality)) > 0
      AND pg_catalog.char_length(pg_catalog.btrim(result.comparison_difference)) > 0
  ) OR NOT EXISTS (
    SELECT 1
    FROM public.perspective_selections AS selection
    WHERE selection.discussion_session_id = p_discussion_session_id
      AND selection.question_id = v_question_id
  ) THEN
    RAISE EXCEPTION 'Discussion is not ready to complete'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.discussion_results AS result
  SET final_option_id = p_option_id,
      final_statement = pg_catalog.btrim(p_statement)
  WHERE result.id = v_result_id
    AND result.user_id = v_user_id;

  v_completed_at := COALESCE(
    v_existing_completed_at,
    pg_catalog.now()
  );
  UPDATE public.discussion_sessions AS session
  SET current_step = 6,
      completed_at = v_completed_at
  WHERE session.id = p_discussion_session_id
    AND session.user_id = v_user_id;

  INSERT INTO public.thought_bricks (user_id, discussion_result_id)
  VALUES (v_user_id, v_result_id)
  ON CONFLICT (discussion_result_id) DO NOTHING;
  GET DIAGNOSTICS v_rows_inserted = ROW_COUNT;

  SELECT brick.id, brick.created_at
  INTO v_brick_id, v_brick_created_at
  FROM public.thought_bricks AS brick
  WHERE brick.discussion_result_id = v_result_id
    AND brick.user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Thought-tower brick could not be loaded'
      USING ERRCODE = 'no_data_found';
  END IF;

  result_completed_at := v_completed_at;
  result_brick_id := v_brick_id;
  result_brick_created_at := v_brick_created_at;
  brick_added := v_rows_inserted = 1;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_discussion(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_discussion(uuid, uuid, text)
  TO authenticated;
