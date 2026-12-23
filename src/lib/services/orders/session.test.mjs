import assert from "node:assert/strict";
import { test } from "node:test";
import { load, submission, owner, A, B, key, plain } from "./test-support.mjs";
const { serverCatalogue } = await load("catalogue.server.ts");
const offers = serverCatalogue();
const { OrderSession } = await load("session.ts", {
  globals: {
    AbortController,
    fetch: () => {
      throw Error("Network forbidden");
    },
  },
});
const receipt = {
  id: key,
  reference: "CA-" + "a".repeat(32),
  service: "resume-creation",
  variant: "fresher",
  basePaise: 49900,
  quoteState: "draft",
  paymentState: "unpaid",
  fulfilmentState: "awaiting_scope",
  createdAt: "2026-12-19T00:00:00Z",
};
function auth(id = A) {
  let callback;
  return {
    getSession: async () => ({ data: { session: { access_token: id, user: { id } } } }),
    onAuthStateChange: (fn) => {
      callback = fn;
      return {
        data: {
          subscription: {
            unsubscribe() {
              callback = null;
            },
          },
        },
      };
    },
    emit(s) {
      callback?.("CHANGED", s);
    },
  };
}
function network({ post, records = [] } = {}) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, init });
    if (init.method === "POST")
      return post ? post(url, init) : Response.json({ confirmed: true, order: receipt });
    return Response.json(
      url.endsWith("/catalogue")
        ? { offerings: plain(offers), creationEnabled: true }
        : { orders: records, hasMore: false },
    );
  };
  return { calls, fetcher };
}
const tick = () => new Promise((r) => setImmediate(r));

test("browser native fetch keeps its global receiver for loading and submission", async () => {
  const calls = [];
  const browser = await load("session.ts", {
    globals: {
      AbortController,
      crypto: { randomUUID: () => key },
      browserReceiver: true,
      // Browsers brand-check native fetch's receiver; Node fetch/mocks do not.
      fetch: function (url, init) {
        if (this?.browserReceiver !== true) throw new TypeError("Illegal invocation");
        calls.push({ url, method: init.method });
        return Promise.resolve(
          Response.json(
            init.method === "POST"
              ? { confirmed: true, order: receipt }
              : url.endsWith("/catalogue")
                ? { offerings: plain(offers), creationEnabled: true }
                : { orders: [], hasMore: false },
          ),
        );
      },
    },
  });
  const s = new browser.OrderSession();
  await s.connect(auth());
  assert.equal(s.state.phase, "ready");
  assert.equal(calls.length, 2);
  await s.submit(submission(offers[0]));
  assert.equal(s.state.receipt?.reference, receipt.reference);
  assert.equal(calls.filter((c) => c.method === "POST").length, 1);
  s.dispose();
});
test("restoration loads owner data only after auth and never adds private URL params", async () => {
  const n = network(),
    s = new OrderSession(n.fetcher, () => key);
  assert.equal(n.calls.length, 0);
  await s.connect(auth());
  assert.equal(s.state.phase, "ready");
  assert.equal(s.state.receipt, null);
  for (const c of n.calls) {
    assert.equal(c.init.cache, "no-store");
    assert.equal(c.init.credentials, "omit");
    assert.equal(c.init.headers.Authorization, "Bearer " + A);
    assert.ok(!c.url.includes("?"));
  }
  s.dispose();
});
test("confirmed server readback is required before exact confirmation message", async () => {
  const n = network(),
    s = new OrderSession(n.fetcher, () => key);
  await s.connect(auth());
  await s.submit(submission(offers[0]));
  assert.equal(s.state.message, "Service request received — quotation and payment pending");
  assert.equal(s.state.receipt.reference, receipt.reference);
  assert.equal(s.state.orders.length, 1);
  s.dispose();
});
test("duplicate pending click causes only one client mutation", async () => {
  let finish;
  const n = network({
      post: () =>
        new Promise((r) => {
          finish = r;
        }),
    }),
    s = new OrderSession(n.fetcher, () => key);
  await s.connect(auth());
  const pending = s.submit(submission(offers[0]));
  await tick();
  await s.submit(submission(offers[0]));
  assert.equal(n.calls.filter((c) => c.init.method === "POST").length, 1);
  finish(Response.json({ confirmed: true, order: receipt }));
  await pending;
  s.dispose();
});
test("ambiguous outcome retains original request key and fields for confirmation retry", async () => {
  let attempts = 0;
  const n = network({
      post: async () =>
        ++attempts === 1
          ? Response.json({ error: "PRIVATE_ERROR" }, { status: 503 })
          : Response.json({ confirmed: true, order: receipt }),
    }),
    s = new OrderSession(n.fetcher, () => key);
  await s.connect(auth());
  await s.submit(submission(offers[0]));
  assert.equal(s.state.phase, "uncertain");
  assert.equal(s.state.receipt, null);
  assert.ok(!s.state.message.includes("PRIVATE_ERROR"));
  await s.submit({ ...submission(offers[0]), name: "Edited Input" });
  const posts = n.calls.filter((c) => c.init.method === "POST");
  assert.equal(posts[0].init.body, posts[1].init.body);
  assert.equal(s.state.phase, "ready");
  s.dispose();
});
test("malformed success is not a receipt or success message", async () => {
  for (const data of [
    { confirmed: false, order: receipt },
    { confirmed: true, order: { ...receipt, reference: "forged" } },
    { confirmed: true, order: { ...receipt, id: "bad" } },
  ]) {
    const n = network({ post: async () => Response.json(data) }),
      s = new OrderSession(n.fetcher, () => key);
    await s.connect(auth());
    await s.submit(submission(offers[0]));
    assert.equal(s.state.phase, "uncertain");
    assert.equal(s.state.receipt, null);
    s.dispose();
  }
});
test("logout clears private records and pending receipt immediately", async () => {
  const a = auth(),
    n = network({ records: [receipt] }),
    s = new OrderSession(n.fetcher, () => key);
  await s.connect(a);
  assert.equal(s.state.orders.length, 1);
  a.emit(null);
  assert.equal(s.state.phase, "signed-out");
  assert.equal(s.state.orders.length, 0);
  assert.equal(s.state.offerings.length, 0);
  assert.equal(s.state.receipt, null);
  s.dispose();
});
test("account switch cancels pending reads and discards stale mutation success", async () => {
  let complete;
  const n = network({
      post: () =>
        new Promise((r) => {
          complete = r;
        }),
    }),
    a = auth(),
    s = new OrderSession(n.fetcher, () => key);
  await s.connect(a);
  const work = s.submit(submission(offers[0]));
  await tick();
  a.emit({ access_token: B, user: { id: B } });
  assert.equal(s.state.receipt, null);
  await tick();
  complete(Response.json({ confirmed: true, order: receipt }));
  await work;
  assert.equal(s.state.receipt, null);
  assert.ok(n.calls.filter((c) => c.init.headers.Authorization === "Bearer " + B).length);
  s.dispose();
});
test("clear during an uncertain result releases input references and blocks another creation until reload", async () => {
  const n = network({
      post: async () => {
        throw Error("PRIVATE");
      },
    }),
    s = new OrderSession(n.fetcher, () => key);
  await s.connect(auth());
  await s.submit(submission(offers[0]));
  s.clearLocalDraft();
  assert.equal(s.state.phase, "error");
  assert.equal(s.state.enabled, false);
  assert.equal(s.state.receipt, null);
  assert.equal(s.state.orders.length, 0);
  const count = n.calls.length;
  await s.submit(submission(offers[0]));
  assert.equal(n.calls.length, count);
  s.dispose();
});
test("expired server authentication clears owner-scoped state", async () => {
  let expire = false;
  const n = network(),
    s = new OrderSession(
      async (url, init) =>
        expire ? Response.json({ error: "unauthorized" }, { status: 401 }) : n.fetcher(url, init),
      () => key,
    );
  await s.connect(auth());
  expire = true;
  await s.submit(submission(offers[0]));
  assert.equal(s.state.phase, "signed-out");
  assert.equal(s.state.orders.length, 0);
  assert.equal(s.state.receipt, null);
  s.dispose();
});
test("load error stays distinct from an empty confirmed order list", async () => {
  const s = new OrderSession(
    async () => {
      throw Error("PRIVATE");
    },
    () => key,
  );
  await s.connect(auth());
  assert.equal(s.state.phase, "error");
  assert.equal(s.state.orders.length, 0);
  assert.ok(!s.state.message.includes("PRIVATE"));
  s.dispose();
});

test("a restricted test account sees its own orders but cannot submit Account A's fixture", async () => {
  const a = auth(B);
  const s = new OrderSession(
    async (url) =>
      Response.json(
        url.endsWith("/catalogue")
          ? { offerings: plain(offers), creationEnabled: false, testAccountRequired: true }
          : { orders: [], hasMore: false },
      ),
    () => key,
  );
  await s.connect(a);
  assert.equal(s.state.phase, "ready");
  assert.equal(s.state.enabled, false);
  assert.match(s.state.message, /requires Account A/);
  await s.submit(submission(offers[0]));
  assert.equal(s.state.receipt, null);
  s.dispose();
});

test("explicit fixture rejection blocks retries and never repeats raw server error text", async () => {
  const n = network({
    post: async () =>
      Response.json(
        { code: "fixture", submissionAttempted: false, error: "SENSITIVE_SERVER_TEXT" },
        { status: 400 },
      ),
  });
  const s = new OrderSession(n.fetcher, () => key);
  await s.connect(auth());
  await s.submit(submission(offers[0]));
  assert.equal(s.state.phase, "error");
  assert.equal(s.state.enabled, false);
  assert.equal(s.state.receipt, null);
  assert.match(s.state.message, /requires Account A/);
  assert.doesNotMatch(s.state.message, /SENSITIVE_SERVER_TEXT|Outcome unconfirmed/);
  await s.submit(submission(offers[0]));
  assert.equal(n.calls.filter((c) => c.init.method === "POST").length, 1);
  s.dispose();
});

test("late unauthorized response from the previous account cannot clear the current account", async () => {
  let complete;
  const n = network({
    post: () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  });
  const a = auth(),
    s = new OrderSession(n.fetcher, () => key);
  await s.connect(a);
  const pending = s.submit(submission(offers[0]));
  await tick();
  a.emit({ access_token: B, user: { id: B } });
  await tick();
  assert.equal(s.state.phase, "ready");
  complete(Response.json({ error: "old session" }, { status: 401 }));
  await pending;
  assert.equal(s.state.phase, "ready");
  assert.equal(s.state.receipt, null);
  s.dispose();
});
