CREATE FUNCTION public.delete_own_discussion(p_discussion_session_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_question_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT session.question_id
  INTO v_question_id
  FROM public.discussion_sessions AS session
  WHERE session.id = p_discussion_session_id
    AND session.user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_question_id::text, 0)
  );

  DELETE FROM public.chat_sessions
  WHERE user_id = v_user_id
    AND discussion_session_id = p_discussion_session_id;

  DELETE FROM public.conversation_messages
  WHERE discussion_session_id = p_discussion_session_id;

  DELETE FROM public.discussion_sessions
  WHERE id = p_discussion_session_id
    AND user_id = v_user_id;

  DELETE FROM public.daily_statistics
  WHERE question_id = v_question_id;

  DELETE FROM public.daily_statistics_runs
  WHERE question_id = v_question_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_discussion(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_own_discussion(uuid)
  TO authenticated;
