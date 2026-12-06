import { classroomStartDate } from "@/lib/classroom";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type UserClient = SupabaseClient<Database>;

export function getSeoulDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function addCalendarDays(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}

export async function getServiceDate(client: UserClient, userId: string) {
  const actualDate = getSeoulDate();
  if (process.env.CLASSROOM_MODE === "true") {
    const { data, error } = await client.from("dev_clock_overrides").select("day_offset").eq("user_id", userId).maybeSingle();
    if (error) throw new Error("체험 날짜 확인 실패");
    return addCalendarDays(classroomStartDate, Math.max(0, Math.min(3, data?.day_offset ?? 0)));
  }
  if (process.env.NODE_ENV !== "development") {
    if (process.env.DEMO_MODE !== "true") return actualDate;
    const { data: profile } = await client.from("profiles").select("is_demo")
      .eq("id", userId).maybeSingle();
    if (!profile?.is_demo) return actualDate;
  }

  const { data, error } = await client
    .from("dev_clock_overrides")
    .select("day_offset")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load development date offset: ${error.message}`);
  }

  return addCalendarDays(actualDate, data?.day_offset ?? 0);
}
