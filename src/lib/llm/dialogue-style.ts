// Convert common mixed speech endings while retaining the content of the reply.
export function normalizePoliteDialogue(text: string) {
  return text
    .replace(/네가/g,"사용자가").replace(/네 생각/g,"생각").replace(/너는/g,"사용자는")
    .replace(/그렇구나(?=[.!?。！？]|$)/g,"그렇군요")
    .replace(/(구나|군)(?=[.!?。！？]|$)/g,"군요")
    .replace(/거네(?=[.!?。！？]|$)/g,"거군요")
    .replace(/(이해해|생각해|중요해|필요해|괜찮아|맞아|같아|달라|있어|없어|않아|했어|됐어|그래|돼|봬|봐)(?=[.!?。！？]|$)/g,"$1요")
    .replace(/해(?=[.!?。！？]|$)/g,"해요")
    .replace(/(거야|거지)(?=[.!?。！？]|$)/g,"거예요")
    .replace(/이야(?=[.!?。！？]|$)/g,"이에요")
    .replace(/뭐야(?=[?？]|$)/g,"무엇인가요")
    .replace(/까(?=[?？]|$)/g,"까요")
    .replace(/줄래(?=[?？]|$)/g,"주시겠어요")
    .replace(/볼래(?=[?？]|$)/g,"볼까요")
    .replace(/줘(?=[.!?。！？]|$)/g,"주세요");
}
export function hasPoliteEndings(text: string) {
  const chunks = text.match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/g) ?? [];
  return chunks.length > 0 && chunks.every(chunk => /(?:요|니다|습니까|세요|십니까)[.!?。！？]*\s*$/.test(chunk.trim()));
}
export function politeFallback(stage: number) {
  return stage===2 ? "그렇게 생각하시는군요. 그 판단에서 가장 중요하게 생각하시는 개념은 무엇인가요?" : stage===3 ? "말씀하신 생각을 조금 더 살펴볼게요. 그 판단에서 가장 중요한 이유는 무엇인가요?" : "말씀하신 기준을 다른 상황에도 적용해 볼게요. 상황이 달라져도 같은 판단을 유지하시겠어요?";
}
