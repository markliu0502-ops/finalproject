import { curriculum } from "./classroom-curriculum";
export const classroomStartDate = "2020-02-01";
export const classroomQuestions = curriculum;
export function perspectiveExplanation(name: string | null | undefined) {
  if (name?.includes("공리")) return "공리주의는 행동이 가져오는 행복과 불편을 함께 고려해. 이 상황에서 각 선택이 나와 상대방, 주변 사람에게 어떤 결과를 가져올지 비교해 볼 수 있어.";
  if (name?.includes("정의") || name?.includes("공정")) return "정의의 관점은 누구에게나 공정한 기회와 규칙이 보장되는지를 살펴봐. 내가 유리한 위치가 아니어도 같은 규칙에 동의할지 생각해 볼 수 있어.";
  if (name?.includes("의무") || name?.includes("칸트")) return "의무론은 결과뿐 아니라 행동의 원칙과 타인에 대한 존중을 중요하게 봐. 같은 원칙을 다른 사람도 지키기를 바라는지 생각해 볼 수 있어.";
  return "다른 가치 기준을 적용하면 같은 상황에서도 판단이 달라질 수 있어. 상대방의 입장과 내 판단의 원칙, 행동의 결과를 함께 생각해 보자.";
}
export function philosopherSuggestions(text: string) {
  const candidates = [
    {name:"존 스튜어트 밀", view:"행동이 가져오는 행복과 피해를 비교하는 관점", keys:/행복|결과|기분|피해|효용|배려/},
    {name:"임마누엘 칸트", view:"타인에 대한 존중과 보편적인 행동 원칙을 강조하는 관점", keys:/정직|신뢰|원칙|의무|존중|거짓/},
    {name:"존 롤스", view:"공정한 기회와 누구에게나 받아들일 만한 규칙을 살피는 관점", keys:/공정|평등|기회|규칙|차별/},
    {name:"아리스토텔레스", view:"상황에 맞는 실천적 판단과 균형을 중시하는 관점", keys:/균형|상황|중용|판단|절제/},
  ];
  return [...candidates].sort((a,b)=>Number(b.keys.test(text))-Number(a.keys.test(text))).slice(0,2);
}
