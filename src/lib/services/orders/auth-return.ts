import { safeDashboardReturn, type DashboardPath } from "@/lib/dashboard/model";
export type AuthReturn = DashboardPath | "/career-services/checkout" | "/career-services/orders";
export function safeAuthReturn(value: unknown): AuthReturn | null {
  if (value === "/career-services/checkout" || value === "/career-services/orders") return value;
  return safeDashboardReturn(value);
}
