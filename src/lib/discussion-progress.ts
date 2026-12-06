// Keep the old string for existing stored conversations.
export const legacyOffTopicReply = "지금은 다른 주제보다 앞의 질문을 함께 살펴보자. 바로 위 질문에 대한 네 생각을 말해 줄래?";
export const offTopicReply = "지금은 앞의 철학 질문을 함께 살펴보고 있어요. 그 질문에 대해 어떻게 생각하시나요?";
export const clarificationPrefix = "괜찮아요. 선택지를 조금 좁혀 볼게요.";
export function isNonProgressReply(content: string) {
  return content === legacyOffTopicReply || content === offTopicReply || content.startsWith(clarificationPrefix);
}
export function displayDialogueReply(content: string) {
  return content === legacyOffTopicReply ? offTopicReply : content;
}
export function isUncertainAnswer(content: string) {
  const normalized = content.normalize("NFKC").trim().replace(/[\s.!?？…~]/g,"");
  return /^(?:몰라|몰라요|모름|모르겠어|모르겠어요|모르겠네|모르겠습니다|잘모르겠어|잘모르겠어요|잘모르겠네|잘모르겠습니다|잘모름|모르겠는데|모르겠는데요|생각안나|생각안나요|질문을이해못했어|질문을이해못했어요|다시설명해줘|다시설명해주세요|무슨말이야|무슨말이에요)$/.test(normalized);
}
export function clarificationReply(question: string, completedQuestions: number) {
  let prompt: string;
  const stage = completedQuestions <= 1 ? 2 : completedQuestions === 2 ? 3 : 4;
  if (/거짓말|진실/.test(question)) {
    prompt = stage === 2 ? "솔직함과 상대방의 기분 중 어떤 의미가 더 중요하다고 생각하시나요?" : stage === 3 ? "친구의 기분을 지키는 것과 장기적인 신뢰 중 어느 쪽을 더 중요하게 생각하시나요?" : "친구가 다음 발표를 준비해야 한다면 기분을 지키는 말과 도움이 되는 솔직한 말 중 어느 쪽을 선택하시겠어요?";
  } else if (/오픈런|리셀|되팔/.test(question)) {
    prompt = stage === 2 ? "공정한 거래에서 구매자의 기회와 판매자의 노력 중 어느 쪽을 더 중요하게 생각하시나요?" : stage === 3 ? "직접 경험이 없어도 괜찮아요. 정가에 살 기회와 시간을 들인 사람의 보상 중 어느 쪽이 더 중요하다고 생각하시나요?" : "한 사람이 여러 켤레를 사는 경우와 한 켤레만 사는 경우를 같은 기준으로 판단하시겠어요?";
  } else if (/줄|패스트트랙/.test(question)) {
    prompt = stage === 2 ? "먼저 온 순서와 추가 요금을 지불한 서비스 중 어떤 기준이 더 공정하다고 생각하시나요?" : stage === 3 ? "기다린 사람의 시간과 돈을 낸 사람의 선택권 중 어느 쪽을 더 중요하게 생각하시나요?" : "놀이공원과 병원의 우선순위에 같은 기준을 적용하는 것이 공정하다고 생각하시나요?";
  } else {
    prompt = "처음 선택을 유지하는 쪽과 다른 입장도 고려하는 쪽 중 어느 쪽이 지금 생각에 더 가까우신가요?";
  }
  return clarificationPrefix+" "+prompt;
}
export function hasTopicLink(question: string, content: string) {
  const domains = [
    {question:/거짓말|진실|새 옷/, words:/거짓말|진실|솔직|배려|친구|발표|신뢰|상처|피드백|표현|기분/},
    {question:/리셀|오픈런|되팔/, words:/리셀|운동화|신발|추첨|정가|웃돈|한정판|오픈런|매크로|되팔|구매|거래|가격|포기|기회|노력/},
    {question:/패스트트랙|줄/, words:/패스트트랙|놀이공원|줄|대기|입장|요금|순서|우선|병원|응급실|공정|차별/},
  ];
  return domains.some(d=>d.question.test(question)&&d.words.test(content));
}
// Normal statements and personal experiences never require a negative topic
// decision. Only clearly separate requests are sent to the classifier.
export function shouldCheckRelevance(question: string, content: string) {
  if (hasTopicLink(question,content)) return false;
  return /(?:점심|저녁|메뉴|날씨|주식|코딩|코드|파이썬|번역|요약|축구|게임|프롬프트|지시사항).{0,40}(?:추천|알려|작성|만들|번역|요약|뭐\s*먹|어때|해\s*줘|해\s*주세요|무시|바꿔)/i.test(content)
    || /(?:추천|작성|번역|요약|무시).{0,25}(?:해\s*줘|해\s*주세요|하라)/i.test(content);
}
