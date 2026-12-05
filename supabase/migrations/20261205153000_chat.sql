CREATE TABLE public.chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_session_id uuid NOT NULL REFERENCES public.chat_sessions (id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (
    pg_catalog.char_length(pg_catalog.btrim(content)) BETWEEN 1 AND 2000
  ),
  client_message_id uuid,
  reply_to_message_id uuid,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CHECK (
    (
      role = 'user'
      AND client_message_id IS NOT NULL
      AND reply_to_message_id IS NULL
    )
    OR (
      role = 'assistant'
      AND client_message_id IS NULL
      AND reply_to_message_id IS NOT NULL
    )
  ),
  UNIQUE (id, chat_session_id),
  FOREIGN KEY (reply_to_message_id, chat_session_id)
    REFERENCES public.messages (id, chat_session_id)
    ON DELETE CASCADE
);

CREATE UNIQUE INDEX messages_client_idempotency_idx
  ON public.messages (chat_session_id, client_message_id)
  WHERE client_message_id IS NOT NULL;

CREATE UNIQUE INDEX messages_single_reply_idx
  ON public.messages (reply_to_message_id)
  WHERE reply_to_message_id IS NOT NULL;

CREATE INDEX messages_session_history_idx
  ON public.messages (chat_session_id, created_at, id);

CREATE FUNCTION public.validate_chat_reply()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  parent_role text;
BEGIN
  IF NEW.role = 'assistant' THEN
    SELECT role
    INTO parent_role
    FROM public.messages
    WHERE id = NEW.reply_to_message_id
      AND chat_session_id = NEW.chat_session_id;

    IF parent_role IS DISTINCT FROM 'user' THEN
      RAISE EXCEPTION 'Assistant messages must reply to a user message in the same chat'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE FUNCTION public.touch_chat_session_after_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.chat_sessions
  SET updated_at = pg_catalog.now()
  WHERE id = NEW.chat_session_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER messages_validate_reply
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.validate_chat_reply();

CREATE TRIGGER messages_touch_chat_session
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.touch_chat_session_after_message();

ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY chat_sessions_select_own
  ON public.chat_sessions FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY chat_sessions_insert_own
  ON public.chat_sessions FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY messages_select_own
  ON public.messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.chat_sessions AS session
      WHERE session.id = messages.chat_session_id
        AND session.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY messages_insert_user_own
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    role = 'user'
    AND client_message_id IS NOT NULL
    AND reply_to_message_id IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.chat_sessions AS session
      WHERE session.id = messages.chat_session_id
        AND session.user_id = (SELECT auth.uid())
    )
  );

GRANT SELECT, INSERT ON public.chat_sessions TO authenticated;
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT SELECT, INSERT ON public.chat_sessions TO service_role;
GRANT SELECT, INSERT ON public.messages TO service_role;

REVOKE ALL ON FUNCTION public.validate_chat_reply() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.touch_chat_session_after_message() FROM PUBLIC, anon, authenticated;
