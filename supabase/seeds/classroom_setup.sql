-- ONLY on the separate classroom Supabase project, never on production.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.daily_questions WHERE publication_date BETWEEN DATE '2020-01-01' AND DATE '2020-01-03'
      AND title <> CASE publication_date WHEN DATE '2020-01-01' THEN '친구의 새 옷에 어떻게 답할까?' WHEN DATE '2020-01-02' THEN '리셀과 오픈런, 공정한 거래일까?' ELSE '돈을 내고 줄을 건너뛰어도 될까?' END) THEN
    RAISE EXCEPTION 'Classroom date collision';
  END IF;
END $$;
INSERT INTO public.daily_questions
(title, scenario, question_text, notification_text, publication_date, philosophical_concepts, philosophical_perspectives, counterexample, is_test_question)
VALUES
('친구의 새 옷에 어떻게 답할까?','친구가 새 옷을 입고 와서 어떠냐고 묻지만 네 취향은 아니야.','첫마디로 뭐라고 할래?','어제의 선의의 거짓말 토론을 마무리해 보자.',DATE '2020-01-01',ARRAY['정직','배려'],ARRAY['공리주의','의무론'],'친구가 자신감을 잃은 상태라면?',true),
('리셀과 오픈런, 공정한 거래일까?','한정판 상품을 사려 오래 줄을 선 사람이 정가보다 비싸게 되팔아.','이 거래는 공정할까?','어제의 공정한 거래 토론을 마무리해 보자.',DATE '2020-01-02',ARRAY['공정성','노력'],ARRAY['정의론','공리주의'],'자동 구매 프로그램으로 상품을 확보했다면?',true),
('돈을 내고 줄을 건너뛰어도 될까?','놀이공원에서 추가 요금을 내면 더 빨리 입장할 수 있어.','패스트트랙은 공정할까?','어제의 패스트트랙 토론을 마무리해 보자.',DATE '2020-01-03',ARRAY['평등','공정성'],ARRAY['정의론','공리주의'],'오래 서 있기 어려운 사람이라면?',true)
ON CONFLICT (publication_date) DO NOTHING;
INSERT INTO public.question_options (question_id,option_text,display_order)
SELECT q.id, CASE WHEN q.publication_date=DATE '2020-01-01' THEN v.first_label ELSE v.other_label END,v.position
FROM public.daily_questions q CROSS JOIN (VALUES ('예쁘다고 말할래.','공정하다고 생각해.',1),('솔직하게 내 취향은 아니라고 말할래.','공정하지 않다고 생각해.',2),('상황에 따라 다르게 말할래.','상황에 따라 다르다고 생각해.',3)) v(first_label,other_label,position)
WHERE q.publication_date BETWEEN DATE '2020-01-01' AND DATE '2020-01-03'
AND NOT EXISTS (SELECT 1 FROM public.question_options o WHERE o.question_id=q.id);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.daily_questions q WHERE q.publication_date BETWEEN DATE '2020-01-01' AND DATE '2020-01-03' AND (SELECT count(*) FROM public.question_options o WHERE o.question_id=q.id) <> 3) THEN
 RAISE EXCEPTION 'Classroom question must have exactly three options';
 END IF;
END $$;
-- Fixed fictional dates, independent per authenticated user.
CREATE OR REPLACE FUNCTION public.current_service_date()
RETURNS date LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT DATE '2020-01-01' + LEAST(3,GREATEST(0,COALESCE((SELECT day_offset FROM public.dev_clock_overrides WHERE user_id=auth.uid()),0))); $$;
CREATE OR REPLACE FUNCTION public.reset_classroom_experience()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 FOR v_id IN SELECT s.id FROM public.discussion_sessions s JOIN public.daily_questions q ON q.id=s.question_id WHERE s.user_id=auth.uid() AND q.publication_date BETWEEN DATE '2020-01-01' AND DATE '2020-01-03'
 LOOP PERFORM public.delete_own_discussion(v_id); END LOOP;
 DELETE FROM public.dev_clock_overrides WHERE user_id=auth.uid();
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.reset_classroom_experience() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reset_classroom_experience() TO authenticated;
COMMIT;
