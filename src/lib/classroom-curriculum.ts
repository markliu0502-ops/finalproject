export type CuratedView = {
  id: string; name: string; school: string; description: string;
  questions: readonly [string, string]; keywords: readonly string[];
};
type Curriculum = {
  date: string; title: string; scenario: string; question: string;
  options: readonly string[]; concepts: readonly string[];
  conceptQuestions: readonly string[]; reasons: readonly string[]; counterexamples: readonly string[];
  views: readonly CuratedView[]; firstViews: readonly string[];
  finalQuestion: string; samples: readonly (readonly string[])[]; sampleCounts: readonly number[];
};
export const curriculum: readonly Curriculum[] = [
  {
    date:"2020-02-01", title:"선의의 거짓말은 정당할까?",
    scenario:"친구가 중요한 발표를 마친 뒤 너에게 평가를 부탁했어. 그런데 너는 친구의 발표가 만족스럽지 않았어.",
    question:"친구의 기분을 위해 거짓말을 하는 것은 정당할까?",
    options:["친구의 기분을 위해 거짓말을 해도 된다","친구의 기분과 관계없이 진실을 말해야 한다","진실을 말하되 표현 방식을 조절해야 한다","구체적인 상황에 따라 다르다"],
    concepts:["거짓말","배려","솔직함","신뢰"],
    conceptQuestions:["네가 말하는 '거짓말'은 사실과 다른 말을 하는 거야, 아니면 말하지 않는 것도 포함돼?","'친구를 위한다'는 건 기분을 지켜주는 거야, 아니면 친구가 더 나아지게 돕는 거야?","'표현을 조절한다'는 것과 '거짓말'의 경계는 어디라고 생각해?"],
    reasons:["거짓말을 했을 때 친구에게 돌아가는 좋은 점은 구체적으로 뭐야?","기분이 상하더라도 진실을 말해야 하는 이유가 뭐야?","비슷한 상황을 직접 겪어본 적 있어? 그때 어떻게 했어?","비슷한 상황을 직접 겪어본 적 있어? 그때 어떻게 했어?"],
    counterexamples:["친구가 같은 발표를 다음 주 면접에서 또 한다면, 그래도 잘했다고 할 거야?","친구가 방금 큰일을 겪어서 많이 지쳐 있는 상태라면, 그래도 바로 말할 거야?","부드럽게 말했는데 친구가 결국 상처받았다면, 그건 실패한 걸까?","상황에 따라 다르다면, 거짓말을 해도 되는 상황과 안 되는 상황을 가르는 기준은 뭐야?"],
    views:[
      {id:"kant", name:"임마누엘 칸트",school:"의무론",description:"거짓말은 결과가 좋든 나쁘든 그 자체로 옳지 않아. 모두가 '상대를 위해서라면 거짓말해도 된다'는 규칙을 따른다면 아무도 서로의 말을 믿지 못하게 되기 때문이야. 상대를 존중한다는 건 그 사람이 진실을 감당할 수 있는 존재로 대하는 거야.",questions:["네가 한 거짓말을 친구가 나중에 알게 된다면, 친구는 존중받았다고 느낄까?","'친구를 위한 거짓말'을 모두가 한다면, 칭찬이라는 말은 어떤 의미가 될까?"],keywords:["정직","신뢰","진실","원칙","의무","존중"]},
      {id:"mill",name:"존 스튜어트 밀",school:"공리주의",description:"옳은 행동은 관련된 사람 모두의 행복을 가장 크게 만드는 행동이야. 그래서 지금 친구의 기분만이 아니라, 앞으로 친구가 얻을 이익과 둘 사이의 신뢰까지 결과 전체를 따져봐야 해. 당장은 거짓말이 행복해 보여도, 길게 보면 솔직한 피드백이 더 큰 이익일 수 있어.",questions:["오늘 친구의 기분과 다음 발표에서의 결과 중, 어느 쪽이 더 큰 영향을 남길까?","거짓말이 들켰을 때 잃는 것까지 계산에 넣으면 판단이 달라질까?"],keywords:["행복","기분","결과","이익","장기","피해"]},
      {id:"aristotle",name:"아리스토텔레스",school:"덕 윤리",description:"중요한 건 규칙이나 계산보다 '좋은 친구라면 어떻게 행동할까'야. 무조건 듣기 좋은 말만 하는 것도, 상처를 생각하지 않고 직설하는 것도 지나친 쪽이야. 때와 방식을 알맞게 고르는 지혜가 진짜 덕이라고 봐.",questions:["네가 존경하는 친구라면 이 상황에서 어떻게 말했을까?","진실을 말할 때 '언제, 어떻게'는 진실만큼 중요할까?"],keywords:["배려","표현","균형","상황","말투","지혜"]}
    ],
    firstViews:["kant","aristotle","mill","mill"],
    finalQuestion:"처음 이유와 비교하면 지금 생각에서 달라진 점이나, 더 단단해진 점은 뭐야?",
    samples:[["친구가 자신감을 잃지 않았으면 좋겠어.","당장 상처받지 않게 해 주고 싶어."],["솔직한 평가가 다음 발표에도 도움이 돼.","거짓말이 들키면 신뢰가 깨질 수 있어."],["좋은 점부터 이야기하고 아쉬운 점을 말하겠어.","사실은 지키되 부드럽게 표현할래."],["친구의 상태에 따라 응답을 달리해야 해.","중요한 발표인지 가벼운 의견인지 고려할래."]],
    sampleCounts:[4,3,9,4],
  },
  {
    date:"2020-02-02",title:"리셀을 위한 오픈런, 괜찮을까?",
    scenario:"한정판 운동화 발매일, 어떤 사람들은 새벽부터 줄을 서서 여러 켤레를 사서 몇 배 가격에 되팔아. 그 바람에 정말 신고 싶었던 사람은 정가로 살 기회를 놓쳤어.",
    question:"되팔기 위해 오픈런하는 것은 정당할까?",
    options:["내 시간과 노력을 들인 자유로운 거래니까 괜찮다","다른 사람의 기회를 빼앗으니 하면 안 된다","개인 한두 켤레는 괜찮지만 대량 구매나 매크로는 안 된다","상황에 따라 다르다"],
    concepts:["정당한 거래","공정","기회","노력"],
    conceptQuestions:["새벽부터 줄 서는 건 '노력'일까? 노력이라면 그 대가를 받는 것도 당연할까?","'공정하다'는 건 모두에게 같은 규칙이 적용되는 거야, 아니면 결과가 비슷한 거야?","'개인 리셀'과 '대량 리셀'을 가르는 기준은 뭐야? 몇 켤레부터 문제가 될까?"],
    reasons:["리셀 덕분에 오히려 이득을 보는 사람도 있을까? 누구야?","리셀 때문에 기회를 잃은 사람은 정확히 무엇을 빼앗긴 걸까?","한정판을 사거나 놓쳐본 경험이 있어? 그때 어떤 기분이었어?","한정판을 사거나 놓쳐본 경험이 있어? 그때 어떤 기분이었어?"],
    counterexamples:["만약 리셀러가 매크로로 1초 만에 100켤레를 샀다면, 그것도 자유로운 거래야?","학생이 용돈을 벌려고 한 켤레만 되판다면, 그것도 하면 안 될까?","한 켤레씩만 사는 사람이 1,000명 모이면 결과는 대량 리셀과 같지 않아?","콘서트 티켓 리셀과 운동화 리셀은 같은 문제일까?"],
    views:[
      {id:"nozick",name:"로버트 노직",school:"자유지상주의",description:"정당하게 얻은 물건을 서로 동의해서 사고파는 거라면, 국가나 다른 사람이 간섭할 이유가 없어. 리셀러는 시간과 수고를 들였고, 구매자는 그 값을 내기로 스스로 선택한 거야. 결과가 불평등해 보여도 과정이 정당하면 문제없다고 봐.",questions:["비싸게 산 사람도 스스로 원해서 샀다면, 누가 피해를 본 걸까?","매크로처럼 다른 사람이 따라 할 수 없는 방법을 썼다면, 그 과정도 정당할까?"],keywords:["자유","노력","거래","동의","정당","소유"]},
      {id:"sandel",name:"마이클 샌델",school:"공동체주의",description:"어떤 것들은 시장에 맡기는 순간 그 의미가 변해. 운동화가 '신고 싶은 사람의 물건'에서 '돈을 벌기 위한 상품'이 되면, 그걸 좋아하는 마음보다 돈이 우선하게 돼. 시장이 효율적인지보다 무엇을 잃는지를 물어야 한다고 봐.",questions:["리셀이 흔해지면 한정판을 기다리는 사람들의 경험은 어떻게 달라질까?","돈으로 거래되면 안 되는 것이 있다면, 운동화는 거기에 해당할까?"],keywords:["의미","시장","경험","공동체","돈","가치"]},
      {id:"rawls",name:"존 롤스",school:"공정으로서의 정의",description:"내가 어떤 처지에 놓일지 모른다고 가정하고 규칙을 정해야 공정해. 새벽에 줄 설 시간이 없는 사람이나 웃돈을 낼 여유가 없는 사람이 될 수도 있다면, 너는 지금의 리셀 구조를 받아들일 수 있을까? 기회가 모두에게 공정하게 열려 있는지가 핵심이야.",questions:["네가 학생이고 시간도 돈도 부족한 입장이라면, 어떤 규칙을 원할까?","1인 1켤레 제한이나 추첨제는 더 공정한 방법일까?"],keywords:["공정","기회","평등","규칙","제한","추첨"]}
    ],
    firstViews:["sandel","nozick","rawls","rawls"],
    finalQuestion:"리셀을 막아야 한다면 누가, 어떤 규칙으로 막는 게 좋을까? 네 생각을 한 문장으로 정리해 볼래?",
    samples:[["시간을 들여 산 물건이니 거래는 자유로워야 해.","수요에 맞춰 가격을 정할 수 있다고 봐."],["정작 신고 싶은 사람이 살 기회를 잃어.","돈을 많이 가진 사람이 독점하는 건 불공정해."],["한두 켤레는 괜찮지만 매크로는 금지해야 해.","구매 수량을 제한하면 공정해질 것 같아."],["구매 방법과 가격에 따라 판단하고 싶어.","운동화와 필수품은 다르게 볼 수 있어."]],
    sampleCounts:[5,6,6,3],
  },
  {
    date:"2020-02-03",title:"돈 내고 줄 건너뛰기(패스트트랙), 공정할까?",
    scenario:"놀이공원에서 1시간째 줄을 서 있는데, 추가 요금을 낸 패스트트랙 손님들이 옆 통로로 먼저 들어가. 그 때문에 일반 줄은 더 느려졌어.",
    question:"돈을 내고 줄을 건너뛰는 것은 공정할까?",
    options:["돈을 냈으니 정당한 서비스다","줄은 먼저 온 순서여야 하니 공정하지 않다","허용하되 일반 줄이 너무 손해 보지 않게 제한해야 한다","상황에 따라 다르다"],
    concepts:["공정","차별","서비스","순서"],
    conceptQuestions:["줄에서 '먼저 온 사람이 먼저'라는 규칙은 왜 공정하다고 느껴질까?","돈을 내고 좋은 좌석을 사는 것과 순서를 사는 것은 같은 걸까?","'일반 줄이 너무 손해 보지 않게'라는 건 어느 정도를 말하는 거야?"],
    reasons:["돈을 낸 사람이 시간을 아끼는 게 왜 당연하다고 생각해?","패스트트랙이 생기면 일반 줄에 선 사람은 구체적으로 뭘 잃어?","패스트트랙 손님을 본 적 있어? 그때 어떤 느낌이었어?","패스트트랙 손님을 본 적 있어? 그때 어떤 느낌이었어?"],
    counterexamples:["응급실에서도 돈을 더 내면 먼저 진료받을 수 있다면, 그것도 괜찮아?","장애가 있는 사람이 먼저 들어가는 것도 '먼저 온 순서'를 어긴 거니까 불공정할까?","패스트트랙 인원을 제한하면 결국 돈 많은 사람끼리의 경쟁이 되지 않을까?","놀이공원은 괜찮고 병원은 안 된다면, 둘을 가르는 기준은 뭐야?"],
    views:[
      {id:"sandel",name:"마이클 샌델",school:"공동체주의",description:"줄서기는 '먼저 온 사람이 먼저'라는, 돈과 관계없이 모두가 평등한 몇 안 되는 규칙이야. 이 규칙을 돈으로 살 수 있게 되면, 시간보다 돈이 많은 사람이 늘 앞서는 사회가 돼. 효율보다 그 공간이 지켜오던 평등의 가치를 먼저 봐야 한다고 봐.",questions:["병원 진료 순서도 돈으로 살 수 있다면 괜찮을까? 놀이공원과는 무엇이 다를까?","줄서기가 지켜주던 가치는 무엇이었을까?"],keywords:["평등","가치","돈","순서","공동체","의미"]},
      {id:"mill",name:"존 스튜어트 밀",school:"공리주의",description:"모든 사람의 만족을 합쳤을 때 더 커지는지가 기준이야. 바쁜 사람은 돈으로 시간을 사고, 놀이공원은 수익이 생기고, 대기 인원이 분산된다면 전체 행복이 늘 수도 있어. 반대로 일반 줄의 불만이 그보다 크다면 정당하지 않아.",questions:["패스트트랙으로 얻는 만족과 일반 줄이 잃는 만족 중 어느 쪽이 더 클까?","패스트트랙 수익으로 입장료가 내려간다면 판단이 달라질까?"],keywords:["만족","행복","효율","수익","시간","결과"]},
      {id:"rawls",name:"존 롤스",school:"차등의 원칙",description:"불평등은 가장 불리한 사람에게도 이익이 될 때만 정당해. 장애가 있는 사람이 먼저 들어가는 건 모두가 동의할 수 있지만, 돈 많은 사람이 앞서는 건 가장 불리한 사람에게 손해만 줄 수 있어. 누구를 위한 우선권인지가 핵심이야.",questions:["장애인 우선 입장과 패스트트랙은 같은 '새치기'일까, 다른 걸까?","일반 줄에 선 사람도 동의할 수 있는 패스트트랙 규칙은 어떤 모습일까?"],keywords:["불리","공정","기회","제한","차별","규칙"]}
    ],
    firstViews:["sandel","mill","rawls","rawls"],
    finalQuestion:"돈으로 순서를 사도 되는 곳과 안 되는 곳이 있다면, 그 기준을 한 문장으로 정리해 볼래?",
    samples:[["추가 요금을 냈으니 합당한 서비스야.","시간을 아끼고 싶은 사람에게 선택권이 있어야 해."],["먼저 온 사람이 먼저 타는 게 공정해.","돈 때문에 순서가 바뀌면 불공평해."],["일반 줄이 너무 느려지지 않게 인원을 제한해야 해.","일정 비율만 패스트트랙을 허용하면 좋겠어."],["놀이공원과 응급실은 기준이 달라야 해.","접근성이나 긴급한 상황은 따로 고려해야 해."]],
    sampleCounts:[5,5,7,3],
  },
];
export function findCurriculum(question: string | null | undefined) {
  return curriculum.find(q => q.question === question || q.title === question);
}
export function firstView(q: Curriculum, option: string | undefined) {
  return q.views.find(v => v.id === q.firstViews[q.options.indexOf(option ?? "")]) ?? q.views[0];
}
// One question per turn: where the curated text contains two questions, use the first.
export function comparisonQuestion(view: CuratedView, tone?: string) {
  const text = view.questions[0].split("?")[0] + "?";
  return tone === "calm" || tone === "serious" ? politeText(text) : text;
}
export function politeText(text: string) {
  return text.replace(/네가/g,"당신이").replace(/너는/g,"당신은").replace(/뭐야\?/g,"무엇인가요?").replace(/볼래\?/g,"볼까요?").replace(/까\?/g,"까요?").replace(/거야\?/g,"건가요?").replace(/어\?/g,"어요?").replace(/해\?/g,"하나요?").replace(/야\?/g,"인가요?").replace(/거야\./g,"거예요.").replace(/이야\./g,"이에요.").replace(/봐야 해\./g,"봐야 해요.").replace(/해\./g,"해요.").replace(/봐\./g,"봐요.").replace(/있어\./g,"있어요.").replace(/없어\./g,"없어요.").replace(/돼\./g,"돼요.").replace(/않아\./g,"않아요.").replace(/달라져\./g,"달라져요.").replace(/때문이야\./g,"때문이에요.");
}
export function savedView(q: Curriculum, question: string | null | undefined) {
  return q.views.find(v => question === comparisonQuestion(v) || question === comparisonQuestion(v,"calm"));
}
export function rankViews(q: Curriculum, choice: string, text: string) {
  const aligned = q.date.endsWith("01") ? ["mill","kant","aristotle","aristotle"] : q.date.endsWith("02") ? ["nozick","sandel","rawls","rawls"] : ["mill","sandel","rawls","rawls"];
  return [...q.views].sort((a,b) => {
    const score=(v:CuratedView)=>v.keywords.filter(k=>text.includes(k)).length + (v.id===aligned[q.options.indexOf(choice)]?2:0);
    return score(b)-score(a);
  }).slice(0,2);
}
export const dialogueExample = "예시(1일차 C): 사용자: 거짓말은 들키면 신뢰가 깨지니까. AI: 신뢰가 깨지는 게 걱정이구나. 표현을 조절하는 것과 거짓말은 어디서부터 달라진다고 생각해? 사용자: 사실은 그대로 말하고 말투랑 순서만 바꾸는 거. AI: 사실은 지키고 방식만 바꾸는 거네. 실제로 그렇게 말해봤던 경험이 있어? 사용자: 친구 그림에 좋은 점부터 말했어. AI: 좋은 점부터 말했구나. 부드럽게 말했는데도 친구가 크게 상처받았다면 어떤 판단을 내릴까?";
export function stageGuide(question: string, option: string, stage: number) {
  const q = findCurriculum(question);
  if (!q) return null;
  const index = q.options.indexOf(option);
  const guide = stage===2 ? (index===2 ? [q.conceptQuestions[2]] : q.conceptQuestions.slice(0,2)) : stage===3 ? [q.reasons[index] ?? q.reasons[3]] : [q.counterexamples[index] ?? q.counterexamples[3]];
  return "큐레이션 질문 가이드(그대로 읽지 말고 직전 응답을 짧게 받아 자연스럽게 변형): " + JSON.stringify({concepts:q.concepts,guide}) + "\n" + dialogueExample + "\n예시를 복제하지 말고 현재 선택에 해당하는 질문 하나만, 최대 3문장으로 답해. 정답·AI 의견 금지. 사용자의 톤 설정 우선.";
}

export function limitGuidedReply(answer: string, question: string, option: string, stage: number, polite: boolean) {
  const q = findCurriculum(question);
  if (!q) return answer;
  const index = q.options.indexOf(option);
  const fallback = stage === 2 ? q.conceptQuestions[index === 2 ? 2 : 0] : stage === 3 ? q.reasons[index] ?? q.reasons[3] : q.counterexamples[index] ?? q.counterexamples[3];
  const mark = answer.search(/[?？]/);
  if (mark < 0) {
    const text = fallback.split("?")[0] + "?";
    return polite ? politeText(text) : text;
  }
  const first = answer.slice(0,mark+1).trim();
  const sentences = first.match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/g) ?? [first];
  return sentences.slice(-3).join("").trim();
}
