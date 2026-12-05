ALTER TABLE public.discussion_results
  ADD COLUMN perspective_question text,
  ADD COLUMN reflection_note text,
  ADD COLUMN reflection_draft text,
  ADD COLUMN comparison_commonality text,
  ADD COLUMN comparison_difference text,
  ADD COLUMN related_perspectives text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD CONSTRAINT discussion_results_reflection_note_length
    CHECK (
      reflection_note IS NULL
      OR pg_catalog.char_length(reflection_note) <= 2000
    ),
  ADD CONSTRAINT discussion_results_reflection_draft_length
    CHECK (
      reflection_draft IS NULL
      OR pg_catalog.char_length(reflection_draft) <= 1000
    ),
  ADD CONSTRAINT discussion_results_comparison_summary_length
    CHECK (
      (comparison_commonality IS NULL OR pg_catalog.char_length(comparison_commonality) <= 500)
      AND (comparison_difference IS NULL OR pg_catalog.char_length(comparison_difference) <= 500)
    ),
  ADD CONSTRAINT discussion_results_related_perspectives_count
    CHECK (pg_catalog.cardinality(related_perspectives) <= 3);
