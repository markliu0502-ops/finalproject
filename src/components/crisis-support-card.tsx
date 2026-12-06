import Link from "next/link";
import { crisisSupportText } from "@/lib/llm/safety";

export function CrisisSupportCard() {
  return (
    <section role="alert" className="mx-auto max-w-3xl rounded-2xl border border-[#BDAE94] bg-[#FBFAF6] p-6">
      <h1 className="text-lg font-medium">지금은 네 안전이 먼저야</h1>
      <p className="mt-3 leading-7">{crisisSupportText}</p>
      <a className="mt-4 block font-medium underline" href="tel:109">자살예방상담전화 109</a>
      <Link className="mt-4 block underline" href="/">대화 멈추고 홈으로</Link>
    </section>
  );
}
