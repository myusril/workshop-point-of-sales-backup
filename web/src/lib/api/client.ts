import { mockAdapter } from "./mock-adapter";
import { liveAdapter } from "./live-adapter";
import { DEMO_TODAY } from "./mock-db";
import { todayWib } from "../utils";

export const apiMode: "mock" | "live" =
  process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

export const api = apiMode === "live" ? liveAdapter : mockAdapter;

export function getReferenceDate(): string {
  return apiMode === "live" ? todayWib() : DEMO_TODAY;
}

export { ApiError } from "./mock-adapter";
