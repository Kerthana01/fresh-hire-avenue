import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  assertDevelopmentSupabaseConfig,
  createDevelopmentSupabaseFetch,
  getSupabaseRuntimeMode,
} from "./supabase-dev-guard";

function publicKey(key: string, projectId: string): boolean {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  try {
    const parts = key.split(".");
    if (parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) return false;
    const encoded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
    return payload.role === "anon" && payload.ref === projectId;
  } catch {
    return false;
  }
}

/** Public sitemap reads never inherit visitor cookies, sessions or server secrets. */
export function sitemapReadClient() {
  const runtime = getSupabaseRuntimeMode(import.meta.env);
  if (!runtime.server) throw new Error("Sitemap reads require the server.");
  // Vite exposes VITE_* values but does not populate non-VITE process settings.
  // A conflicting explicit server setting fails validation instead of falling back.
  const config = {
    url: process.env.SUPABASE_URL ?? import.meta.env.VITE_SUPABASE_URL,
    projectId: process.env.SUPABASE_PROJECT_ID ?? import.meta.env.VITE_SUPABASE_PROJECT_ID,
    publishableKey:
      process.env.SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  };
  if (runtime.development)
    assertDevelopmentSupabaseConfig(config, {
      url: import.meta.env.VITE_SUPABASE_URL,
      projectId: import.meta.env.VITE_SUPABASE_PROJECT_ID,
      publishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    });
  if (
    !config.url ||
    !config.projectId ||
    !config.publishableKey ||
    !publicKey(config.publishableKey, config.projectId) ||
    ![
      "https://" + config.projectId + ".supabase.co",
      "https://" + config.projectId + ".supabase.co/",
    ].includes(config.url)
  )
    throw new Error("Sitemap public configuration is unavailable.");

  const origin = new URL(config.url).origin;
  const transport = runtime.development
    ? createDevelopmentSupabaseFetch("shared-ssr")
    : (input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init);
  return createClient<Database>(config.url, config.publishableKey, {
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) => {
        const request = new Request(input, {
          ...init,
          redirect: "error",
          credentials: "omit",
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        const target = new URL(request.url);
        if (
          !["GET", "HEAD"].includes(request.method) ||
          target.origin !== origin ||
          target.username ||
          target.password ||
          !["/rest/v1/jobs", "/rest/v1/categories"].includes(target.pathname)
        )
          throw new Error("Sitemap permits public collection reads only.");
        return transport(request, { redirect: "error" });
      },
    },
  });
}
