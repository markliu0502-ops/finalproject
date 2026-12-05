import { notFound } from "next/navigation";
import { DevClockControl } from "@/components/dev-clock-control";

export default function DevClockPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <DevClockControl />;
}
