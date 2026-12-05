CREATE TABLE public.agora_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  source_result_id uuid NOT NULL UNIQUE
    REFERENCES public.discussion_results (id) ON DELETE CASCADE,
  thought_brick_id uuid NOT NULL
    REFERENCES public.thought_bricks (id) ON DELETE CASCADE,
  question_id uuid NOT NULL,
  option_id uuid NOT NULL,
  is_anonymous boolean NOT NULL DEFAULT true,
  author_name text,
  is_demo boolean NOT NULL DEFAULT false,
  final_statement text NOT NULL,
  share_reason boolean NOT NULL DEFAULT false,
  public_reason text,
  published_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  is_hidden boolean NOT NULL DEFAULT false,
  hidden_at timestamptz,
  hidden_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reaction_count integer NOT NULL DEFAULT 0 CHECK (reaction_count >= 0),
  FOREIGN KEY (source_result_id, question_id)
    REFERENCES public.discussion_results (id, question_id)
    ON DELETE CASCADE,
  FOREIGN KEY (option_id, question_id)
    REFERENCES public.question_options (id, question_id)
    ON DELETE RESTRICT,
  CHECK (
    (is_anonymous AND author_name IS NULL)
    OR (
      NOT is_anonymous
      AND author_name IS NOT NULL
      AND pg_catalog.char_length(pg_catalog.btrim(author_name)) BETWEEN 1 AND 40
    )
  ),
  CHECK (
    pg_catalog.char_length(pg_catalog.btrim(final_statement)) BETWEEN 1 AND 1000
  ),
  CHECK (
    (share_reason AND public_reason IS NOT NULL
      AND pg_catalog.char_length(pg_catalog.btrim(public_reason)) BETWEEN 1 AND 500)
    OR (NOT share_reason AND public_reason IS NULL)
  ),
  CHECK (is_hidden = (hidden_at IS NOT NULL))
);

CREATE INDEX agora_posts_public_feed_idx
  ON public.agora_posts (published_at DESC, id DESC)
  WHERE NOT is_hidden;
CREATE INDEX agora_posts_question_option_idx
  ON public.agora_posts (question_id, option_id, published_at DESC);

CREATE TABLE public.agora_post_reactions (
  post_id uuid NOT NULL REFERENCES public.agora_posts (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE public.agora_post_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.agora_posts (id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (
    reason IN ('personal_information', 'harassment', 'hate_speech', 'spam', 'other')
  ),
  details text CHECK (
    details IS NULL OR pg_catalog.char_length(pg_catalog.btrim(details)) <= 500
  ),
  status text NOT NULL DEFAULT 'open' CHECK (
    status IN ('open', 'reviewed', 'dismissed')
  ),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  UNIQUE (post_id, reporter_id)
);

CREATE INDEX agora_post_reports_open_idx
  ON public.agora_post_reports (post_id)
  WHERE status = 'open';

ALTER TABLE public.agora_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agora_post_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agora_post_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY agora_posts_select_visible_or_own
  ON public.agora_posts FOR SELECT TO anon, authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (NOT is_hidden AND published_at <= pg_catalog.now())
  );

CREATE POLICY agora_posts_insert_own_completed_result
  ON public.agora_posts FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND NOT is_hidden
    AND hidden_at IS NULL
    AND hidden_by IS NULL
    AND reaction_count = 0
    AND EXISTS (
      SELECT 1
      FROM public.discussion_results AS result
      JOIN public.discussion_sessions AS session
        ON session.id = result.discussion_session_id
       AND session.user_id = result.user_id
       AND session.question_id = result.question_id
      JOIN public.thought_bricks AS brick
        ON brick.discussion_result_id = result.id
       AND brick.user_id = result.user_id
      JOIN public.profiles AS profile
        ON profile.id = result.user_id
      WHERE result.id = agora_posts.source_result_id
        AND result.user_id = (SELECT auth.uid())
        AND result.question_id = agora_posts.question_id
        AND result.final_option_id = agora_posts.option_id
        AND result.final_statement = agora_posts.final_statement
        AND session.completed_at IS NOT NULL
        AND brick.id = agora_posts.thought_brick_id
        AND profile.is_demo = agora_posts.is_demo
    )
  );

CREATE POLICY agora_posts_update_own
  ON public.agora_posts FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.discussion_results AS result
      JOIN public.discussion_sessions AS session
        ON session.id = result.discussion_session_id
       AND session.user_id = result.user_id
       AND session.question_id = result.question_id
      JOIN public.thought_bricks AS brick
        ON brick.discussion_result_id = result.id
       AND brick.user_id = result.user_id
      JOIN public.profiles AS profile
        ON profile.id = result.user_id
      WHERE result.id = agora_posts.source_result_id
        AND result.user_id = (SELECT auth.uid())
        AND result.question_id = agora_posts.question_id
        AND result.final_option_id = agora_posts.option_id
        AND result.final_statement = agora_posts.final_statement
        AND session.completed_at IS NOT NULL
        AND brick.id = agora_posts.thought_brick_id
        AND profile.is_demo = agora_posts.is_demo
    )
  );

CREATE POLICY agora_posts_delete_own
  ON public.agora_posts FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY daily_questions_select_agora_context
  ON public.daily_questions FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.agora_posts AS post
      WHERE post.question_id = daily_questions.id
        AND NOT post.is_hidden
        AND post.published_at <= pg_catalog.now()
    )
  );

CREATE POLICY question_options_select_agora_context
  ON public.question_options FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.agora_posts AS post
      WHERE post.option_id = question_options.id
        AND post.question_id = question_options.question_id
        AND NOT post.is_hidden
        AND post.published_at <= pg_catalog.now()
    )
  );

CREATE POLICY agora_reactions_select_own
  ON public.agora_post_reactions FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY agora_reports_select_own
  ON public.agora_post_reports FOR SELECT TO authenticated
  USING (reporter_id = (SELECT auth.uid()));

CREATE POLICY agora_reports_insert_own_visible_post
  ON public.agora_post_reports FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.agora_posts AS post
      WHERE post.id = agora_post_reports.post_id
        AND post.user_id <> (SELECT auth.uid())
        AND NOT post.is_hidden
        AND post.published_at <= pg_catalog.now()
    )
  );

GRANT SELECT (
  id,
  thought_brick_id,
  question_id,
  option_id,
  is_anonymous,
  author_name,
  is_demo,
  final_statement,
  share_reason,
  public_reason,
  published_at,
  is_hidden,
  reaction_count
) ON public.agora_posts TO anon, authenticated;
GRANT DELETE ON public.agora_posts TO authenticated;

GRANT SELECT (post_id) ON public.agora_post_reactions TO authenticated;
GRANT SELECT (
  id,
  post_id,
  reporter_id,
  reason,
  details,
  status,
  created_at
) ON public.agora_post_reports TO authenticated;
GRANT INSERT (post_id, reporter_id, reason, details)
  ON public.agora_post_reports TO authenticated;
GRANT SELECT ON public.daily_questions, public.question_options TO anon;

CREATE FUNCTION public.list_agora_feed()
RETURNS TABLE (
  id uuid,
  thought_brick_id uuid,
  question_id uuid,
  option_id uuid,
  is_anonymous boolean,
  author_name text,
  is_demo boolean,
  final_statement text,
  share_reason boolean,
  public_reason text,
  published_at timestamptz,
  is_hidden boolean,
  reaction_count integer,
  is_mine boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    post.id,
    post.thought_brick_id,
    post.question_id,
    post.option_id,
    post.is_anonymous,
    post.author_name,
    post.is_demo,
    post.final_statement,
    post.share_reason,
    post.public_reason,
    post.published_at,
    post.is_hidden,
    post.reaction_count,
    post.user_id = auth.uid()
  FROM public.agora_posts AS post
  WHERE NOT post.is_hidden
    AND post.published_at <= pg_catalog.now()
  ORDER BY post.published_at DESC, post.id DESC
  LIMIT 200;
$$;

CREATE FUNCTION public.get_own_agora_post(p_source_result_id uuid)
RETURNS TABLE (
  id uuid,
  is_anonymous boolean,
  author_name text,
  share_reason boolean,
  public_reason text,
  published_at timestamptz,
  is_hidden boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    post.id,
    post.is_anonymous,
    post.author_name,
    post.share_reason,
    post.public_reason,
    post.published_at,
    post.is_hidden
  FROM public.agora_posts AS post
  WHERE post.source_result_id = p_source_result_id
    AND post.user_id = auth.uid()
  LIMIT 1;
$$;

CREATE FUNCTION public.publish_agora_post(
  p_discussion_session_id uuid,
  p_is_anonymous boolean,
  p_author_name text,
  p_share_reason boolean,
  p_public_reason text
)
RETURNS TABLE (
  post_id uuid,
  published_at timestamptz,
  is_hidden boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_result_id uuid;
  v_question_id uuid;
  v_option_id uuid;
  v_final_statement text;
  v_brick_id uuid;
  v_is_demo boolean;
  v_author_name text;
  v_public_reason text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_discussion_session_id IS NULL
     OR p_is_anonymous IS NULL
     OR p_share_reason IS NULL
     OR (NOT p_is_anonymous AND (
       p_author_name IS NULL
       OR pg_catalog.char_length(pg_catalog.btrim(p_author_name)) NOT BETWEEN 1 AND 40
     ))
     OR (p_share_reason AND (
       p_public_reason IS NULL
       OR pg_catalog.char_length(pg_catalog.btrim(p_public_reason)) NOT BETWEEN 1 AND 500
     ))
     OR (NOT p_share_reason AND p_public_reason IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid Agora publication settings'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT
    result.id,
    result.question_id,
    result.final_option_id,
    result.final_statement,
    brick.id,
    profile.is_demo
  INTO
    v_result_id,
    v_question_id,
    v_option_id,
    v_final_statement,
    v_brick_id,
    v_is_demo
  FROM public.discussion_sessions AS session
  JOIN public.discussion_results AS result
    ON result.discussion_session_id = session.id
   AND result.user_id = session.user_id
   AND result.question_id = session.question_id
  JOIN public.thought_bricks AS brick
    ON brick.discussion_result_id = result.id
   AND brick.user_id = result.user_id
  JOIN public.profiles AS profile
    ON profile.id = result.user_id
  WHERE session.id = p_discussion_session_id
    AND session.user_id = v_user_id
    AND session.completed_at IS NOT NULL
    AND result.final_option_id IS NOT NULL
    AND pg_catalog.btrim(result.final_statement) <> '';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'A completed discussion and tombstone are required'
      USING ERRCODE = 'no_data_found';
  END IF;

  v_author_name := CASE
    WHEN p_is_anonymous THEN NULL
    ELSE pg_catalog.btrim(p_author_name)
  END;
  v_public_reason := CASE
    WHEN p_share_reason THEN pg_catalog.btrim(p_public_reason)
    ELSE NULL
  END;

  INSERT INTO public.agora_posts AS existing (
    user_id,
    source_result_id,
    thought_brick_id,
    question_id,
    option_id,
    is_anonymous,
    author_name,
    is_demo,
    final_statement,
    share_reason,
    public_reason
  )
  VALUES (
    v_user_id,
    v_result_id,
    v_brick_id,
    v_question_id,
    v_option_id,
    p_is_anonymous,
    v_author_name,
    v_is_demo,
    pg_catalog.btrim(v_final_statement),
    p_share_reason,
    v_public_reason
  )
  ON CONFLICT (source_result_id) DO UPDATE
  SET
    thought_brick_id = EXCLUDED.thought_brick_id,
    question_id = EXCLUDED.question_id,
    option_id = EXCLUDED.option_id,
    is_anonymous = EXCLUDED.is_anonymous,
    author_name = EXCLUDED.author_name,
    is_demo = EXCLUDED.is_demo,
    final_statement = EXCLUDED.final_statement,
    share_reason = EXCLUDED.share_reason,
    public_reason = EXCLUDED.public_reason
  WHERE existing.user_id = v_user_id
    AND NOT existing.is_hidden
  RETURNING
    existing.id,
    existing.published_at,
    existing.is_hidden
  INTO post_id, published_at, is_hidden;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'This Agora post cannot be updated'
      USING ERRCODE = 'no_data_found';
  END IF;

  RETURN NEXT;
END;
$$;

CREATE FUNCTION public.moderate_agora_post(
  p_post_id uuid,
  p_moderator_id uuid,
  p_is_hidden boolean
)
RETURNS TABLE (
  post_id uuid,
  is_hidden boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_post_id IS NULL OR p_moderator_id IS NULL OR p_is_hidden IS NULL THEN
    RAISE EXCEPTION 'Invalid moderation request'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  UPDATE public.agora_posts AS post
  SET
    is_hidden = p_is_hidden,
    hidden_at = CASE WHEN p_is_hidden THEN pg_catalog.now() ELSE NULL END,
    hidden_by = CASE WHEN p_is_hidden THEN p_moderator_id ELSE NULL END
  WHERE post.id = p_post_id
  RETURNING post.id, post.is_hidden INTO post_id, is_hidden;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agora post was not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  IF p_is_hidden THEN
    UPDATE public.agora_post_reports AS report
    SET
      status = 'reviewed',
      reviewed_at = pg_catalog.now(),
      reviewed_by = p_moderator_id
    WHERE report.post_id = p_post_id
      AND report.status = 'open';
  END IF;

  RETURN NEXT;
END;
$$;

CREATE FUNCTION public.toggle_agora_reaction(p_post_id uuid)
RETURNS TABLE (
  liked boolean,
  current_reaction_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_post_owner uuid;
  v_current_count integer;
  v_existing_reaction boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT post.user_id, post.reaction_count
  INTO v_post_owner, v_current_count
  FROM public.agora_posts AS post
  WHERE post.id = p_post_id
    AND NOT post.is_hidden
    AND post.published_at <= pg_catalog.now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agora post is not available'
      USING ERRCODE = 'no_data_found';
  END IF;
  IF v_post_owner = v_user_id THEN
    RAISE EXCEPTION 'You cannot react to your own post'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.agora_post_reactions AS reaction
    WHERE reaction.post_id = p_post_id
      AND reaction.user_id = v_user_id
  )
  INTO v_existing_reaction;

  IF v_existing_reaction THEN
    DELETE FROM public.agora_post_reactions AS reaction
    WHERE reaction.post_id = p_post_id
      AND reaction.user_id = v_user_id;
    UPDATE public.agora_posts AS post
    SET reaction_count = pg_catalog.greatest(post.reaction_count - 1, 0)
    WHERE post.id = p_post_id
    RETURNING post.reaction_count INTO current_reaction_count;
    liked := false;
  ELSE
    INSERT INTO public.agora_post_reactions (post_id, user_id)
    VALUES (p_post_id, v_user_id);
    UPDATE public.agora_posts AS post
    SET reaction_count = post.reaction_count + 1
    WHERE post.id = p_post_id
    RETURNING post.reaction_count INTO current_reaction_count;
    liked := true;
  END IF;

  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_agora_reaction(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_agora_reaction(uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.list_agora_feed()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_agora_feed()
  TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_own_agora_post(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_agora_post(uuid)
  TO authenticated;

REVOKE ALL ON FUNCTION public.publish_agora_post(uuid, boolean, text, boolean, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_agora_post(uuid, boolean, text, boolean, text)
  TO authenticated;

REVOKE ALL ON FUNCTION public.moderate_agora_post(uuid, uuid, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.moderate_agora_post(uuid, uuid, boolean)
  TO service_role;
