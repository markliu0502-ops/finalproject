-- Run ONLY on the existing isolated classroom database.
BEGIN;
DO $$ BEGIN
 IF public.current_service_date() NOT IN (DATE '2020-01-01', DATE '2020-02-01') THEN
   RAISE EXCEPTION 'Not the existing classroom database; stop';
 END IF;
END $$;
INSERT INTO public.daily_questions (title, scenario, question_text, notification_text, publication_date, philosophical_concepts, philosophical_perspectives, counterexample, is_test_question)
VALUES ('선의의 거짓말은 정당할까?','친구가 중요한 발표를 마친 뒤 너에게 평가를 부탁했어. 그런데 너는 친구의 발표가 만족스럽지 않았어.','친구의 기분을 위해 거짓말을 하는 것은 정당할까?','어제 선의의 거짓말은 정당할까?에 대한 토론을 마무리해 보세요.','2020-02-01',ARRAY['거짓말','배려','솔직함','신뢰'],ARRAY['임마누엘 칸트','존 스튜어트 밀','아리스토텔레스'],'친구가 같은 발표를 다음 주 면접에서 또 한다면, 그래도 잘했다고 할 거야?',true)
ON CONFLICT (publication_date) DO NOTHING;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.daily_questions WHERE publication_date = DATE '2020-02-01' AND title = '선의의 거짓말은 정당할까?' AND scenario = '친구가 중요한 발표를 마친 뒤 너에게 평가를 부탁했어. 그런데 너는 친구의 발표가 만족스럽지 않았어.' AND question_text = '친구의 기분을 위해 거짓말을 하는 것은 정당할까?') THEN RAISE EXCEPTION 'Curriculum date collision'; END IF;
END $$;
INSERT INTO public.question_options(question_id,option_text,display_order)
SELECT q.id,v.option_text,v.position FROM public.daily_questions q CROSS JOIN (VALUES ('친구의 기분을 위해 거짓말을 해도 된다',1),('친구의 기분과 관계없이 진실을 말해야 한다',2),('진실을 말하되 표현 방식을 조절해야 한다',3),('구체적인 상황에 따라 다르다',4)) v(option_text,position)
WHERE q.publication_date=DATE '2020-02-01' AND NOT EXISTS (SELECT 1 FROM public.question_options o WHERE o.question_id=q.id)
;
DO $$ BEGIN
 IF (SELECT array_agg(o.option_text ORDER BY o.display_order) FROM public.question_options o JOIN public.daily_questions q ON q.id=o.question_id WHERE q.publication_date=DATE '2020-02-01') IS DISTINCT FROM ARRAY['친구의 기분을 위해 거짓말을 해도 된다','친구의 기분과 관계없이 진실을 말해야 한다','진실을 말하되 표현 방식을 조절해야 한다','구체적인 상황에 따라 다르다'] THEN RAISE EXCEPTION 'Curriculum option collision'; END IF;
END $$;
INSERT INTO public.daily_questions (title, scenario, question_text, notification_text, publication_date, philosophical_concepts, philosophical_perspectives, counterexample, is_test_question)
VALUES ('리셀을 위한 오픈런, 괜찮을까?','한정판 운동화 발매일, 어떤 사람들은 새벽부터 줄을 서서 여러 켤레를 사서 몇 배 가격에 되팔아. 그 바람에 정말 신고 싶었던 사람은 정가로 살 기회를 놓쳤어.','되팔기 위해 오픈런하는 것은 정당할까?','어제 리셀을 위한 오픈런, 괜찮을까?에 대한 토론을 마무리해 보세요.','2020-02-02',ARRAY['정당한 거래','공정','기회','노력'],ARRAY['로버트 노직','마이클 샌델','존 롤스'],'만약 리셀러가 매크로로 1초 만에 100켤레를 샀다면, 그것도 자유로운 거래야?',true)
ON CONFLICT (publication_date) DO NOTHING;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.daily_questions WHERE publication_date = DATE '2020-02-02' AND title = '리셀을 위한 오픈런, 괜찮을까?' AND scenario = '한정판 운동화 발매일, 어떤 사람들은 새벽부터 줄을 서서 여러 켤레를 사서 몇 배 가격에 되팔아. 그 바람에 정말 신고 싶었던 사람은 정가로 살 기회를 놓쳤어.' AND question_text = '되팔기 위해 오픈런하는 것은 정당할까?') THEN RAISE EXCEPTION 'Curriculum date collision'; END IF;
END $$;
INSERT INTO public.question_options(question_id,option_text,display_order)
SELECT q.id,v.option_text,v.position FROM public.daily_questions q CROSS JOIN (VALUES ('내 시간과 노력을 들인 자유로운 거래니까 괜찮다',1),('다른 사람의 기회를 빼앗으니 하면 안 된다',2),('개인 한두 켤레는 괜찮지만 대량 구매나 매크로는 안 된다',3),('상황에 따라 다르다',4)) v(option_text,position)
WHERE q.publication_date=DATE '2020-02-02' AND NOT EXISTS (SELECT 1 FROM public.question_options o WHERE o.question_id=q.id)
;
DO $$ BEGIN
 IF (SELECT array_agg(o.option_text ORDER BY o.display_order) FROM public.question_options o JOIN public.daily_questions q ON q.id=o.question_id WHERE q.publication_date=DATE '2020-02-02') IS DISTINCT FROM ARRAY['내 시간과 노력을 들인 자유로운 거래니까 괜찮다','다른 사람의 기회를 빼앗으니 하면 안 된다','개인 한두 켤레는 괜찮지만 대량 구매나 매크로는 안 된다','상황에 따라 다르다'] THEN RAISE EXCEPTION 'Curriculum option collision'; END IF;
END $$;
INSERT INTO public.daily_questions (title, scenario, question_text, notification_text, publication_date, philosophical_concepts, philosophical_perspectives, counterexample, is_test_question)
VALUES ('돈 내고 줄 건너뛰기(패스트트랙), 공정할까?','놀이공원에서 1시간째 줄을 서 있는데, 추가 요금을 낸 패스트트랙 손님들이 옆 통로로 먼저 들어가. 그 때문에 일반 줄은 더 느려졌어.','돈을 내고 줄을 건너뛰는 것은 공정할까?','어제 돈 내고 줄 건너뛰기(패스트트랙), 공정할까?에 대한 토론을 마무리해 보세요.','2020-02-03',ARRAY['공정','차별','서비스','순서'],ARRAY['마이클 샌델','존 스튜어트 밀','존 롤스'],'응급실에서도 돈을 더 내면 먼저 진료받을 수 있다면, 그것도 괜찮아?',true)
ON CONFLICT (publication_date) DO NOTHING;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.daily_questions WHERE publication_date = DATE '2020-02-03' AND title = '돈 내고 줄 건너뛰기(패스트트랙), 공정할까?' AND scenario = '놀이공원에서 1시간째 줄을 서 있는데, 추가 요금을 낸 패스트트랙 손님들이 옆 통로로 먼저 들어가. 그 때문에 일반 줄은 더 느려졌어.' AND question_text = '돈을 내고 줄을 건너뛰는 것은 공정할까?') THEN RAISE EXCEPTION 'Curriculum date collision'; END IF;
END $$;
INSERT INTO public.question_options(question_id,option_text,display_order)
SELECT q.id,v.option_text,v.position FROM public.daily_questions q CROSS JOIN (VALUES ('돈을 냈으니 정당한 서비스다',1),('줄은 먼저 온 순서여야 하니 공정하지 않다',2),('허용하되 일반 줄이 너무 손해 보지 않게 제한해야 한다',3),('상황에 따라 다르다',4)) v(option_text,position)
WHERE q.publication_date=DATE '2020-02-03' AND NOT EXISTS (SELECT 1 FROM public.question_options o WHERE o.question_id=q.id)
;
DO $$ BEGIN
 IF (SELECT array_agg(o.option_text ORDER BY o.display_order) FROM public.question_options o JOIN public.daily_questions q ON q.id=o.question_id WHERE q.publication_date=DATE '2020-02-03') IS DISTINCT FROM ARRAY['돈을 냈으니 정당한 서비스다','줄은 먼저 온 순서여야 하니 공정하지 않다','허용하되 일반 줄이 너무 손해 보지 않게 제한해야 한다','상황에 따라 다르다'] THEN RAISE EXCEPTION 'Curriculum option collision'; END IF;
END $$;
DO $$ BEGIN
 IF public.current_service_date() = DATE '2020-01-01' THEN
   UPDATE public.dev_clock_overrides SET day_offset=0, updated_at=now();
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.current_service_date()
RETURNS date LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$ SELECT DATE '2020-02-01' + LEAST(3,GREATEST(0,COALESCE((SELECT day_offset FROM public.dev_clock_overrides WHERE user_id=auth.uid()),0))); $$;
CREATE OR REPLACE FUNCTION public.reset_classroom_experience()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 FOR v_id IN SELECT s.id FROM public.discussion_sessions s JOIN public.daily_questions q ON q.id=s.question_id WHERE s.user_id=auth.uid() AND q.publication_date BETWEEN DATE '2020-02-01' AND DATE '2020-02-03'
 LOOP PERFORM public.delete_own_discussion(v_id); END LOOP;
 DELETE FROM public.dev_clock_overrides WHERE user_id=auth.uid();
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.reset_classroom_experience() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reset_classroom_experience() TO authenticated;
COMMIT;
