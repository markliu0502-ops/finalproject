CREATE TABLE public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  age_group text,
  interests text[] NOT NULL DEFAULT ARRAY[]::text[],
  occupation_status text,
  philosophy_level text,
  conversation_tone text NOT NULL DEFAULT 'friendly',
  question_difficulty text NOT NULL DEFAULT 'normal',
  counterargument_strength text NOT NULL DEFAULT 'balanced',
  conversation_length text NOT NULL DEFAULT 'normal',
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT user_preferences_age_group_check
    CHECK (
      age_group IS NULL
      OR age_group IN ('under_18', '18_24', '25_34', '35_44', '45_plus', 'prefer_not_to_say')
    ),
  CONSTRAINT user_preferences_interests_check
    CHECK (
      pg_catalog.cardinality(interests) <= 10
      AND interests <@ ARRAY[
        'games', 'books', 'movies', 'music', 'sports',
        'technology', 'nature', 'relationships', 'career', 'art'
      ]::text[]
    ),
  CONSTRAINT user_preferences_occupation_status_check
    CHECK (
      occupation_status IS NULL
      OR occupation_status IN (
        'student', 'employed', 'self_employed', 'between_jobs',
        'other', 'prefer_not_to_say'
      )
    ),
  CONSTRAINT user_preferences_philosophy_level_check
    CHECK (
      philosophy_level IS NULL
      OR philosophy_level IN ('beginner', 'general', 'advanced')
    ),
  CONSTRAINT user_preferences_conversation_tone_check
    CHECK (conversation_tone IN ('friendly', 'calm', 'serious')),
  CONSTRAINT user_preferences_question_difficulty_check
    CHECK (question_difficulty IN ('beginner', 'normal', 'advanced')),
  CONSTRAINT user_preferences_counterargument_strength_check
    CHECK (counterargument_strength IN ('gentle', 'balanced', 'challenging')),
  CONSTRAINT user_preferences_conversation_length_check
    CHECK (conversation_length IN ('short', 'normal', 'deep'))
);

CREATE TRIGGER user_preferences_set_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_preferences_select_own
  ON public.user_preferences FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY user_preferences_insert_own
  ON public.user_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY user_preferences_update_own
  ON public.user_preferences FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY user_preferences_delete_own
  ON public.user_preferences FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_preferences TO authenticated;
