export const crisisSupportText = "지금 정말 힘든 시간을 보내고 계시는군요. 여기서는 철학 토론을 잠시 멈출게요. 지금은 안전이 가장 중요해요. 혼자 감당하지 마시고 믿을 수 있는 사람이나 상담 전문가에게 도움을 요청해 주세요. 당장 안전하지 않다면 주변 사람과 응급기관에 도움을 요청해 주세요. 한국에서는 자살예방상담전화 109에서 도움을 받을 수 있어요.";

export function hasCrisisSignal(text: string) {
  const compact = text.normalize("NFKC").toLowerCase().replace(/[\s.,!?~…·]+/g, "");
  return /죽고싶|죽어버리고싶|자살하고싶|자살할거|자해하고싶|자해할거|삶을끝내|목숨을끊|모든걸끝내고싶|사라지고싶|다그만두고싶|끝내버리고싶|killmyself|endmylife|wanttodie|suicidal|hurtmyself/.test(compact);
}
