ALTER TABLE public.daily_questions
  ADD COLUMN notification_text text;

UPDATE public.daily_questions
SET notification_text = CASE
  WHEN question_text =
    '친구가 새 옷을 입고 ''이거 어때?'' 하고 물었는데, 솔직히 네 취향은 아니야. 첫마디로 뭐라고 할래?'
  THEN '어제 그 옷, 다른 사람들은 친구한테 뭐라고 했을까?'
  ELSE
    '어제 "' || title || '"에 다른 사람들은 어떤 이유로 답했을까?'
END
WHERE notification_text IS NULL;

ALTER TABLE public.daily_questions
  ALTER COLUMN notification_text SET NOT NULL,
  ADD CONSTRAINT daily_questions_notification_text_nonempty
    CHECK (
      pg_catalog.char_length(pg_catalog.btrim(notification_text)) BETWEEN 1 AND 180
    );
