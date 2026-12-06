-- Run manually in the demo Supabase project's SQL Editor.
-- Two draft questions; existing dates and records are never overwritten.
-- Change these relative dates if the demo schedule requires it.
BEGIN;
WITH inserted AS (
  INSERT INTO public.daily_questions (
    title, scenario, question_text, notification_text, publication_date,
    philosophical_concepts, philosophical_perspectives, counterexample, is_test_question
  ) VALUES
    (
      '리셀과 오픈런, 공정한 거래일까?',
      '한정판 상품을 사기 위해 오랜 시간 줄을 선 사람이 상품을 정가보다 비싸게 되팔려고 해.',
      '이 거래는 공정하다고 생각해?',
      '어제 한정판 거래의 공정함에 대해 다른 사람들은 어떤 생각을 했을까?',
      (now() AT TIME ZONE 'Asia/Seoul')::date + 1,
      ARRAY['공정성','노력','기회'], ARRAY['공리주의','정의론'],
      '자동 구매 프로그램으로 상품을 먼저 확보했다면 판단은 달라질까?', false
    ),
    (
      '돈을 내고 줄을 건너뛰어도 될까?',
      '놀이공원에서 추가 요금을 낸 사람은 일반 대기 줄보다 빠르게 입장할 수 있어.',
      '패스트트랙은 공정하다고 생각해?',
      '어제 패스트트랙에 대한 서로 다른 관점을 만나 보자.',
      (now() AT TIME ZONE 'Asia/Seoul')::date + 2,
      ARRAY['평등','공정성','자유'], ARRAY['공리주의','정의론'],
      '신체적 어려움 때문에 오래 서 있을 수 없는 사람이라면 판단이 달라질까?', false
    )
  ON CONFLICT (publication_date) DO NOTHING
  RETURNING id
)
INSERT INTO public.question_options (question_id, option_text, display_order)
SELECT q.id, o.label, o.position
FROM inserted q
CROSS JOIN (VALUES ('공정하다고 생각해.',1),('공정하지 않다고 생각해.',2),('상황에 따라 다르다고 생각해.',3)) AS o(label,position);
COMMIT;
