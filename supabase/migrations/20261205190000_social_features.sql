ALTER TABLE public.profiles
  ADD COLUMN avatar_style text NOT NULL DEFAULT 'sage'
    CHECK (avatar_style IN ('sage', 'olive', 'clay', 'sky'));

REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name, avatar_style, has_completed_onboarding)
  ON public.profiles TO authenticated;

ALTER TABLE public.agora_post_reactions RENAME TO reactions;

CREATE TABLE public.friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  user_high uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  requester_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CHECK (user_low < user_high),
  CHECK (requester_id <> addressee_id),
  CHECK (
    (requester_id = user_low AND addressee_id = user_high)
    OR (requester_id = user_high AND addressee_id = user_low)
  ),
  UNIQUE (user_low, user_high)
);

CREATE TABLE public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE INDEX friendships_addressee_status_idx
  ON public.friendships (addressee_id, status, updated_at DESC);
CREATE INDEX friendships_requester_status_idx
  ON public.friendships (requester_id, status, updated_at DESC);
CREATE INDEX user_blocks_blocked_idx
  ON public.user_blocks (blocked_id, blocker_id);
CREATE INDEX reactions_user_created_idx
  ON public.reactions (user_id, created_at DESC);

ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY friendships_select_participant
  ON public.friendships FOR SELECT TO authenticated
  USING (
    requester_id = (SELECT auth.uid())
    OR addressee_id = (SELECT auth.uid())
  );

CREATE POLICY user_blocks_select_owner
  ON public.user_blocks FOR SELECT TO authenticated
  USING (blocker_id = (SELECT auth.uid()));

CREATE FUNCTION public.is_blocked_with_user(p_target_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.user_blocks AS block
      WHERE (block.blocker_id = auth.uid() AND block.blocked_id = p_target_id)
         OR (block.blocker_id = p_target_id AND block.blocked_id = auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION public.is_blocked_with_user(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_blocked_with_user(uuid)
  TO anon, authenticated;

REVOKE ALL ON TABLE public.friendships, public.user_blocks
  FROM PUBLIC, anon, authenticated;

DROP POLICY agora_posts_select_visible_or_own ON public.agora_posts;
CREATE POLICY agora_posts_select_visible_or_own
  ON public.agora_posts FOR SELECT TO anon, authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (
      NOT is_hidden
      AND published_at <= pg_catalog.now()
      AND NOT public.is_blocked_with_user(user_id)
    )
  );

DROP POLICY agora_reports_insert_own_visible_post ON public.agora_post_reports;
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
        AND NOT public.is_blocked_with_user(post.user_id)
    )
  );

CREATE OR REPLACE FUNCTION public.list_agora_feed()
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
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_blocks AS block
      WHERE (block.blocker_id = auth.uid() AND block.blocked_id = post.user_id)
         OR (block.blocker_id = post.user_id AND block.blocked_id = auth.uid())
    )
  ORDER BY post.published_at DESC, post.id DESC
  LIMIT 200;
$$;

CREATE FUNCTION public.get_own_social_profile()
RETURNS TABLE (
  user_id uuid,
  display_name text,
  avatar_style text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT profile.id, profile.display_name, profile.avatar_style
  FROM public.profiles AS profile
  WHERE profile.id = auth.uid();
$$;

CREATE FUNCTION public.search_friend_users(p_query text)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  avatar_style text,
  relationship_state text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_query text := pg_catalog.btrim(p_query);
  v_exact_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_query IS NULL OR pg_catalog.char_length(v_query) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Search must contain 2 to 80 characters'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF v_query ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    v_exact_id := v_query::uuid;
  END IF;

  RETURN QUERY
  SELECT
    profile.id,
    profile.display_name,
    profile.avatar_style,
    CASE
      WHEN friendship.status = 'accepted' THEN 'accepted'
      WHEN friendship.status = 'pending'
        AND friendship.requester_id = v_user_id THEN 'outgoing'
      WHEN friendship.status = 'pending' THEN 'incoming'
      WHEN friendship.status = 'rejected'
        AND friendship.addressee_id = v_user_id THEN 'rejected_by_me'
      WHEN friendship.status = 'rejected' THEN 'rejected_by_them'
      ELSE 'none'
    END
  FROM public.profiles AS profile
  LEFT JOIN public.friendships AS friendship
    ON friendship.user_low = LEAST(v_user_id, profile.id)
   AND friendship.user_high = GREATEST(v_user_id, profile.id)
  WHERE profile.id <> v_user_id
    AND (
      (v_exact_id IS NOT NULL AND profile.id = v_exact_id)
      OR (
        v_exact_id IS NULL
        AND profile.display_name IS NOT NULL
        AND pg_catalog.left(
          pg_catalog.lower(profile.display_name),
          pg_catalog.char_length(v_query)
        ) = pg_catalog.lower(v_query)
      )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_blocks AS block
      WHERE (block.blocker_id = v_user_id AND block.blocked_id = profile.id)
         OR (block.blocker_id = profile.id AND block.blocked_id = v_user_id)
    )
  ORDER BY pg_catalog.lower(COALESCE(profile.display_name, '')), profile.id
  LIMIT 12;
END;
$$;

CREATE FUNCTION public.list_my_social_people(p_category text)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  avatar_style text,
  friendship_id uuid,
  status text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_category NOT IN ('friends', 'incoming', 'outgoing', 'blocked') THEN
    RAISE EXCEPTION 'Invalid social list'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_category = 'blocked' THEN
    RETURN QUERY
    SELECT
      profile.id,
      profile.display_name,
      profile.avatar_style,
      NULL::uuid,
      'blocked'::text,
      block.created_at
    FROM public.user_blocks AS block
    JOIN public.profiles AS profile ON profile.id = block.blocked_id
    WHERE block.blocker_id = v_user_id
    ORDER BY block.created_at DESC, profile.id;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    profile.id,
    profile.display_name,
    profile.avatar_style,
    friendship.id,
    friendship.status,
    friendship.created_at
  FROM public.friendships AS friendship
  JOIN public.profiles AS profile
    ON profile.id = CASE
      WHEN friendship.requester_id = v_user_id THEN friendship.addressee_id
      ELSE friendship.requester_id
    END
  WHERE CASE p_category
    WHEN 'friends' THEN friendship.status = 'accepted'
    WHEN 'incoming' THEN
      friendship.status = 'pending' AND friendship.addressee_id = v_user_id
    WHEN 'outgoing' THEN
      friendship.status = 'pending' AND friendship.requester_id = v_user_id
  END
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_blocks AS block
      WHERE (block.blocker_id = v_user_id AND block.blocked_id = profile.id)
         OR (block.blocker_id = profile.id AND block.blocked_id = v_user_id)
    )
  ORDER BY friendship.created_at DESC, profile.id;
END;
$$;

CREATE FUNCTION public.request_friendship(p_target_id uuid)
RETURNS TABLE (
  friendship_id uuid,
  status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_low_id uuid;
  v_high_id uuid;
  v_friendship_id uuid;
  v_requester_id uuid;
  v_addressee_id uuid;
  v_status text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_target_id IS NULL OR p_target_id = v_user_id THEN
    RAISE EXCEPTION 'A user cannot request themselves'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (v_user_id, p_target_id)
  ORDER BY profile.id
  FOR UPDATE;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles AS profile WHERE profile.id = p_target_id
  ) THEN
    RAISE EXCEPTION 'User was not found'
      USING ERRCODE = 'no_data_found';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.user_blocks AS block
    WHERE (block.blocker_id = v_user_id AND block.blocked_id = p_target_id)
       OR (block.blocker_id = p_target_id AND block.blocked_id = v_user_id)
  ) THEN
    RAISE EXCEPTION 'Friend requests are unavailable for blocked users'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_low_id := LEAST(v_user_id, p_target_id);
  v_high_id := GREATEST(v_user_id, p_target_id);
  SELECT friendship.id, friendship.requester_id, friendship.addressee_id, friendship.status
  INTO v_friendship_id, v_requester_id, v_addressee_id, v_status
  FROM public.friendships AS friendship
  WHERE friendship.user_low = v_low_id
    AND friendship.user_high = v_high_id
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.friendships (
      user_low,
      user_high,
      requester_id,
      addressee_id,
      status
    )
    VALUES (v_low_id, v_high_id, v_user_id, p_target_id, 'pending')
    RETURNING id INTO v_friendship_id;
    v_status := 'pending';
  ELSIF v_status = 'accepted' THEN
    RAISE EXCEPTION 'Users are already friends'
      USING ERRCODE = 'unique_violation';
  ELSIF v_status = 'pending' AND v_requester_id = v_user_id THEN
    RAISE EXCEPTION 'A friend request is already pending'
      USING ERRCODE = 'unique_violation';
  ELSIF v_status = 'pending' THEN
    RAISE EXCEPTION 'Accept or reject the incoming friend request first'
      USING ERRCODE = 'raise_exception';
  ELSIF v_status = 'rejected' AND v_addressee_id = v_user_id THEN
    UPDATE public.friendships
    SET
      requester_id = v_user_id,
      addressee_id = p_target_id,
      status = 'pending',
      created_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
    WHERE id = v_friendship_id;
    v_status := 'pending';
  ELSE
    RAISE EXCEPTION 'The previous request was rejected'
      USING ERRCODE = 'raise_exception';
  END IF;

  friendship_id := v_friendship_id;
  status := v_status;
  RETURN NEXT;
END;
$$;

CREATE FUNCTION public.respond_to_friendship(
  p_friendship_id uuid,
  p_decision text
)
RETURNS TABLE (status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_requester_id uuid;
  v_addressee_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_decision NOT IN ('accept', 'reject') THEN
    RAISE EXCEPTION 'Invalid friend request decision'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT friendship.requester_id, friendship.addressee_id
  INTO v_requester_id, v_addressee_id
  FROM public.friendships AS friendship
  WHERE friendship.id = p_friendship_id;
  IF NOT FOUND OR v_addressee_id <> v_user_id THEN
    RAISE EXCEPTION 'Friend request was not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (v_user_id, v_requester_id)
  ORDER BY profile.id
  FOR UPDATE;

  IF EXISTS (
    SELECT 1
    FROM public.user_blocks AS block
    WHERE (block.blocker_id = v_user_id AND block.blocked_id = v_requester_id)
       OR (block.blocker_id = v_requester_id AND block.blocked_id = v_user_id)
  ) THEN
    RAISE EXCEPTION 'This friend request is unavailable'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.friendships
  SET
    status = CASE WHEN p_decision = 'accept' THEN 'accepted' ELSE 'rejected' END,
    updated_at = pg_catalog.now()
  WHERE id = p_friendship_id
    AND addressee_id = v_user_id
    AND status = 'pending'
  RETURNING public.friendships.status INTO status;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Friend request is no longer pending'
      USING ERRCODE = 'no_data_found';
  END IF;
  RETURN NEXT;
END;
$$;

CREATE FUNCTION public.remove_friendship(p_target_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_low_id uuid;
  v_high_id uuid;
  v_deleted integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_target_id IS NULL OR p_target_id = v_user_id THEN
    RAISE EXCEPTION 'Invalid friend'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (v_user_id, p_target_id)
  ORDER BY profile.id
  FOR UPDATE;
  v_low_id := LEAST(v_user_id, p_target_id);
  v_high_id := GREATEST(v_user_id, p_target_id);
  DELETE FROM public.friendships
  WHERE user_low = v_low_id
    AND user_high = v_high_id
    AND status = 'accepted';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$$;

CREATE FUNCTION public.block_user(p_target_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_low_id uuid;
  v_high_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_target_id IS NULL OR p_target_id = v_user_id THEN
    RAISE EXCEPTION 'Invalid user to block'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (v_user_id, p_target_id)
  ORDER BY profile.id
  FOR UPDATE;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles AS profile WHERE profile.id = p_target_id
  ) THEN
    RAISE EXCEPTION 'User was not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  PERFORM post.id
  FROM public.agora_posts AS post
  WHERE post.user_id IN (v_user_id, p_target_id)
  ORDER BY post.id
  FOR UPDATE;

  v_low_id := LEAST(v_user_id, p_target_id);
  v_high_id := GREATEST(v_user_id, p_target_id);
  INSERT INTO public.user_blocks (blocker_id, blocked_id)
  VALUES (v_user_id, p_target_id)
  ON CONFLICT (blocker_id, blocked_id) DO NOTHING;

  DELETE FROM public.friendships
  WHERE user_low = v_low_id AND user_high = v_high_id;

  WITH removed AS (
    DELETE FROM public.reactions AS reaction
    USING public.agora_posts AS post
    WHERE reaction.post_id = post.id
      AND (
        (reaction.user_id = v_user_id AND post.user_id = p_target_id)
        OR (reaction.user_id = p_target_id AND post.user_id = v_user_id)
      )
    RETURNING reaction.post_id
  ),
  removed_counts AS (
    SELECT removed.post_id, pg_catalog.count(*)::integer AS count
    FROM removed
    GROUP BY removed.post_id
  )
  UPDATE public.agora_posts AS post
  SET reaction_count = pg_catalog.greatest(post.reaction_count - removed_counts.count, 0)
  FROM removed_counts
  WHERE post.id = removed_counts.post_id;

  RETURN true;
END;
$$;

CREATE FUNCTION public.unblock_user(p_target_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_deleted integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_target_id IS NULL OR p_target_id = v_user_id THEN
    RAISE EXCEPTION 'Invalid user to unblock'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (v_user_id, p_target_id)
  ORDER BY profile.id
  FOR UPDATE;

  DELETE FROM public.user_blocks
  WHERE blocker_id = v_user_id
    AND blocked_id = p_target_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$$;

CREATE FUNCTION public.get_friend_profile(p_target_id uuid)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  avatar_style text,
  public_brick_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL OR p_target_id IS NULL OR p_target_id = v_user_id THEN
    RAISE EXCEPTION 'Friend profile was not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  RETURN QUERY
  SELECT
    profile.id,
    profile.display_name,
    profile.avatar_style,
    (
      SELECT pg_catalog.count(*)
      FROM public.agora_posts AS post
      WHERE post.user_id = profile.id
        AND NOT post.is_hidden
        AND post.published_at <= pg_catalog.now()
    )
  FROM public.profiles AS profile
  WHERE profile.id = p_target_id
    AND EXISTS (
      SELECT 1
      FROM public.friendships AS friendship
      WHERE friendship.status = 'accepted'
        AND friendship.user_low = LEAST(v_user_id, p_target_id)
        AND friendship.user_high = GREATEST(v_user_id, p_target_id)
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_blocks AS block
      WHERE (block.blocker_id = v_user_id AND block.blocked_id = p_target_id)
         OR (block.blocker_id = p_target_id AND block.blocked_id = v_user_id)
    );

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Friend profile was not found'
      USING ERRCODE = 'no_data_found';
  END IF;
END;
$$;

CREATE FUNCTION public.get_friend_public_posts(p_target_id uuid)
RETURNS TABLE (
  id uuid,
  question_title text,
  question_text text,
  option_text text,
  final_statement text,
  public_reason text,
  published_at timestamptz,
  thought_brick_id uuid,
  reaction_count integer,
  is_demo boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL OR p_target_id IS NULL OR p_target_id = v_user_id
     OR NOT EXISTS (
       SELECT 1
       FROM public.friendships AS friendship
       WHERE friendship.status = 'accepted'
         AND friendship.user_low = LEAST(v_user_id, p_target_id)
         AND friendship.user_high = GREATEST(v_user_id, p_target_id)
     )
     OR EXISTS (
       SELECT 1
       FROM public.user_blocks AS block
       WHERE (block.blocker_id = v_user_id AND block.blocked_id = p_target_id)
          OR (block.blocker_id = p_target_id AND block.blocked_id = v_user_id)
     ) THEN
    RAISE EXCEPTION 'Friend profile was not found'
      USING ERRCODE = 'no_data_found';
  END IF;

  RETURN QUERY
  SELECT
    post.id,
    question.title,
    question.question_text,
    option.option_text,
    post.final_statement,
    CASE WHEN post.share_reason THEN post.public_reason ELSE NULL END,
    post.published_at,
    post.thought_brick_id,
    post.reaction_count,
    post.is_demo
  FROM public.agora_posts AS post
  JOIN public.daily_questions AS question ON question.id = post.question_id
  JOIN public.question_options AS option
    ON option.id = post.option_id
   AND option.question_id = post.question_id
  WHERE post.user_id = p_target_id
    AND NOT post.is_hidden
    AND post.published_at <= pg_catalog.now()
  ORDER BY post.published_at DESC, post.id DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_agora_reaction(p_post_id uuid)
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
  v_existing_reaction boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication is required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT post.user_id
  INTO v_post_owner
  FROM public.agora_posts AS post
  WHERE post.id = p_post_id
    AND NOT post.is_hidden
    AND post.published_at <= pg_catalog.now();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Agora post is not available'
      USING ERRCODE = 'no_data_found';
  END IF;
  IF v_post_owner = v_user_id THEN
    RAISE EXCEPTION 'You cannot react to your own post'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (v_user_id, v_post_owner)
  ORDER BY profile.id
  FOR UPDATE;

  IF EXISTS (
    SELECT 1
    FROM public.user_blocks AS block
    WHERE (block.blocker_id = v_user_id AND block.blocked_id = v_post_owner)
       OR (block.blocker_id = v_post_owner AND block.blocked_id = v_user_id)
  ) THEN
    RAISE EXCEPTION 'Interaction with a blocked user is unavailable'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT post.user_id
  INTO v_post_owner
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
    FROM public.reactions AS reaction
    WHERE reaction.post_id = p_post_id
      AND reaction.user_id = v_user_id
  )
  INTO v_existing_reaction;

  IF v_existing_reaction THEN
    DELETE FROM public.reactions AS reaction
    WHERE reaction.post_id = p_post_id
      AND reaction.user_id = v_user_id;
    UPDATE public.agora_posts AS post
    SET reaction_count = pg_catalog.greatest(post.reaction_count - 1, 0)
    WHERE post.id = p_post_id
    RETURNING post.reaction_count INTO current_reaction_count;
    liked := false;
  ELSE
    INSERT INTO public.reactions (post_id, user_id)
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

REVOKE ALL ON FUNCTION public.get_own_social_profile()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_social_profile()
  TO authenticated;
REVOKE ALL ON FUNCTION public.search_friend_users(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.search_friend_users(text)
  TO authenticated;
REVOKE ALL ON FUNCTION public.list_my_social_people(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_social_people(text)
  TO authenticated;
REVOKE ALL ON FUNCTION public.request_friendship(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_friendship(uuid)
  TO authenticated;
REVOKE ALL ON FUNCTION public.respond_to_friendship(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_friendship(uuid, text)
  TO authenticated;
REVOKE ALL ON FUNCTION public.remove_friendship(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_friendship(uuid)
  TO authenticated;
REVOKE ALL ON FUNCTION public.block_user(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.block_user(uuid)
  TO authenticated;
REVOKE ALL ON FUNCTION public.unblock_user(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unblock_user(uuid)
  TO authenticated;
REVOKE ALL ON FUNCTION public.get_friend_profile(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_friend_profile(uuid)
  TO authenticated;
REVOKE ALL ON FUNCTION public.get_friend_public_posts(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_friend_public_posts(uuid)
  TO authenticated;
REVOKE ALL ON FUNCTION public.toggle_agora_reaction(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_agora_reaction(uuid)
  TO authenticated;
