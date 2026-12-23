import {
  assertDevelopmentSupabaseConfig,
  createDevelopmentSupabaseFetch,
} from "@/lib/supabase-dev-guard";
import { OrderError } from "./types";

export interface OrderTransport {
  request(
    path: string,
    init?: RequestInit,
    token?: string,
  ): Promise<{ status: number; data: unknown }>;
  verify(token: string): Promise<unknown>;
}
export function hasOrderServerSecret(): boolean {
  const key = process.env.SUPABASE_SECRET_KEY;
  return typeof key === "string" && /^sb_secret_[A-Za-z0-9_-]+$/.test(key) && key.length <= 256;
}
export function orderTransport(): OrderTransport {
  // Public Auth/RLS reads need no privileged credential. Vite does not populate
  // non-VITE process settings; use the same pinned public configuration as the browser.
  // A present, conflicting server setting still fails the peer validation below.
  const url = process.env.SUPABASE_URL ?? import.meta.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = hasOrderServerSecret() ? process.env.SUPABASE_SECRET_KEY : undefined;
  assertDevelopmentSupabaseConfig(
    {
      url,
      projectId: process.env.SUPABASE_PROJECT_ID ?? import.meta.env.VITE_SUPABASE_PROJECT_ID,
      publishableKey: key,
    },
    {
      url: import.meta.env.VITE_SUPABASE_URL,
      projectId: import.meta.env.VITE_SUPABASE_PROJECT_ID,
      publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
  );
  if (
    url !== "https://vaaotbjrtndrtijfsfqs.supabase.co" ||
    !key ||
    !import.meta.env.DEV ||
    import.meta.env.PROD
  )
    throw new OrderError("unavailable");
  const guardedFetch = createDevelopmentSupabaseFetch("privileged-server");
  return {
    async verify(token) {
      const response = await guardedFetch(url + "/auth/v1/user", {
        headers: { apikey: key, Authorization: "Bearer " + token },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new OrderError("auth");
      return response.json();
    },
    async request(path, init = {}, token) {
      if (!path.startsWith("service_orders?") && !path.startsWith("customer_service_orders?"))
        throw new OrderError("unavailable");
      const credential = token ? key : serviceKey;
      // Only the separately gated creation/readback path may use a server secret.
      if (!credential) throw new OrderError("unavailable");
      const response = await guardedFetch(url + "/rest/v1/" + path, {
        ...init,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
        headers: {
          apikey: credential,
          // Modern API keys are opaque, not user JWTs. Only customer RLS reads
          // carry Authorization; the gateway resolves the server apikey itself.
          ...(token ? { Authorization: "Bearer " + token } : {}),
          "Content-Type": "application/json",
          ...(init.method === "POST" ? { Prefer: "return=representation" } : {}),
        },
      });
      const data: unknown = await response.json();
      return { status: response.status, data };
    },
  };
}
