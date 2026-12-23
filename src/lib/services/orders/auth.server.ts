import { isUuid, object } from "./validation";
import { OrderError } from "./types";
import type { OrderTransport } from "./database.server";

// Existing, separately verified development accounts only. Never shipped to the browser.
const developmentAccounts = new Set([
  "88546175-0109-481f-b04e-b3da1a296152",
  "0520d4f6-11b8-4496-86d4-f3fc03ffe87b",
]);
export async function verifyOrderCustomer(request: Request, transport: OrderTransport) {
  const header = request.headers.get("authorization");
  if (!header || !/^Bearer [^\s]+$/.test(header) || header.length > 8192)
    throw new OrderError("auth");
  const token = header.slice(7);
  const user = object(await transport.verify(token));
  if (
    !isUuid(user.id) ||
    !developmentAccounts.has(user.id) ||
    typeof user.email_confirmed_at !== "string" ||
    !Number.isFinite(Date.parse(user.email_confirmed_at))
  )
    throw new OrderError("auth");
  return { id: user.id, token, verifiedAt: user.email_confirmed_at };
}
