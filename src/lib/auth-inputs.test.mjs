// Actual Auth route, existing VM convention, synthetic inputs and stubbed SDK only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const PASSWORD = "SYNTHETIC_PASSWORD_FOR_OFFLINE_TESTS_ONLY";
const EMAIL = "fictional@example.invalid";
const originalFetch = globalThis.fetch;
let networkCalls = 0;
globalThis.fetch = () => {
  networkCalls++;
  throw Error("Offline test forbids network");
};
after(() => {
  globalThis.fetch = originalFetch;
  assert.equal(networkCalls, 0);
});
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const jsx = (type, props) => ({ type, props: props ?? {} });
function nodes(node) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return [node, ...nodes(node.props?.children)];
}
function element(node) {
  if (node == null || typeof node !== "object") return node;
  if (Array.isArray(node))
    return node.map((child, key) => {
      const result = element(child);
      return React.isValidElement(result) ? React.cloneElement(result, { key }) : result;
    });
  if (typeof node.type === "function") return element(node.type(node.props));
  const { children, ref, ...props } = node.props;
  return React.createElement(node.type, props, element(children));
}
async function fixture({ signIn, signUp, returnTo, user = null, loading = false } = {}) {
  const slots = [],
    effects = [],
    calls = {
      signIn: [],
      signUp: [],
      oauth: [],
      errors: [],
      successes: [],
      navigation: [],
      fullDocument: [],
      console: [],
    };
  const authState = { user, loading };
  let index = 0;
  function slot(kind, initial) {
    const i = index++;
    if (!slots[i]) slots[i] = { kind, value: initial };
    assert.equal(slots[i].kind, kind);
    return slots[i];
  }
  const hooks = {
    useState(initial) {
      const s = slot("state", initial);
      return [
        s.value,
        (value) => {
          s.value = typeof value === "function" ? value(s.value) : value;
        },
      ];
    },
    useRef(initial) {
      const s = slot("ref", { current: initial });
      return s.value;
    },
    useEffect(callback) {
      slot("effect", null);
      effects.push(callback);
    },
  };
  const context = createContext({
    window: {
      location: {
        origin: "http://127.0.0.1:8080",
        assign: (path) => calls.fullDocument.push(path),
      },
    },
    console: Object.fromEntries(
      ["log", "debug", "info", "warn", "error"].map((name) => [
        name,
        (...args) => calls.console.push([name, args]),
      ]),
    ),
  });
  async function synthetic(values) {
    const m = new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context },
    );
    await m.link(() => assert.fail("Unexpected import"));
    await m.evaluate();
    return m;
  }
  const model = new SourceTextModule(
    ts.transpileModule(read("dashboard/model.ts"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { context },
  );
  await model.link(() => assert.fail());
  await model.evaluate();
  const definitions = {
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@tanstack/react-router": {
      createFileRoute: () => (options) => ({
        ...options,
        useSearch: () => options.validateSearch({ returnTo }),
      }),
      useNavigate: () => (options) => calls.navigation.push(options),
    },
    "lucide-react": { Briefcase: "span" },
    "@/integrations/supabase/client": {
      supabase: {
        auth: {
          signInWithPassword: async (args) => {
            calls.signIn.push({ ...args });
            return signIn ? signIn(args) : { error: null };
          },
          signUp: async (args) => {
            calls.signUp.push({ ...args });
            return signUp ? signUp(args) : { error: null };
          },
        },
      },
    },
    "@/integrations/lovable/index": {
      lovable: {
        auth: {
          signInWithOAuth: async (...args) => {
            calls.oauth.push(args);
            return { redirected: true };
          },
        },
      },
    },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/label": { Label: "label" },
    "@/components/ui/tabs": {
      Tabs: "section",
      TabsContent: "section",
      TabsList: "section",
      TabsTrigger: "button",
    },
    sonner: {
      toast: {
        error: (message) => calls.errors.push(message),
        success: (message) => calls.successes.push(message),
      },
    },
    "@/lib/auth": { useAuth: () => authState },
  };
  const route = new SourceTextModule(
    ts.transpileModule(read("../routes/auth.tsx"), {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    { context },
  );
  await route.link(async (name) => {
    if (name === "@/lib/dashboard/model") return model;
    if (name === "@/lib/services/orders/auth-return") {
      const returns = new SourceTextModule(
        ts.transpileModule(read("services/orders/auth-return.ts"), {
          compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
        }).outputText,
        { context },
      );
      await returns.link(() => model);
      await returns.evaluate();
      return returns;
    }
    assert.ok(definitions[name], name);
    return synthetic(definitions[name]);
  });
  await route.evaluate();
  let tree;
  function render() {
    index = 0;
    effects.length = 0;
    tree = route.namespace.Route.component();
    assert.equal(index, slots.length);
    return tree;
  }
  render();
  const inputs = () => nodes(tree).filter((n) => n.type === "input");
  const input = (id) => inputs().find((n) => n.props.id === id);
  const signInElement = { value: "" },
    signUpElement = { value: "" };
  input("signin-password").props.ref.current = signInElement;
  input("signup-password").props.ref.current = signUpElement;
  input("signin-email").props.onChange({ target: { value: EMAIL } });
  render();
  return {
    calls,
    slots,
    authState,
    render,
    inputs,
    input,
    signInElement,
    signUpElement,
    effects: () => effects.forEach((fn) => fn()),
    markup: () => renderToStaticMarkup(element(tree)),
    submit: (mode) =>
      nodes(tree)
        .filter((n) => n.type === "form")
        [mode === "signin" ? 0 : 1].props.onSubmit({ preventDefault() {} }),
    busy: () =>
      nodes(tree)
        .filter((n) => n.type === "button" && n.props.type === "submit")
        .every((n) => n.props.disabled),
    detached: (mode) => {
      input(mode + "-password").props.ref.current = null;
    },
  };
}

test("both password inputs are uncontrolled and have independent refs and correct autocomplete", async () => {
  const f = await fixture();
  const passwords = f.inputs().filter((n) => n.props.type === "password");
  assert.equal(passwords.length, 2);
  assert.notEqual(passwords[0].props.ref, passwords[1].props.ref);
  for (const node of passwords) {
    assert.equal(node.props.name, "password");
    assert.equal(node.props.required, true);
    assert.equal(Object.hasOwn(node.props, "value"), false);
    assert.equal(Object.hasOwn(node.props, "defaultValue"), false);
    assert.equal(Object.hasOwn(node.props, "onChange"), false);
  }
  assert.equal(f.input("signin-password").props.autoComplete, "current-password");
  assert.equal(f.input("signup-password").props.autoComplete, "new-password");
  assert.equal(f.input("signup-password").props.minLength, 6);
});
test("email/password labels target distinct field IDs and username autocomplete is present", async () => {
  const f = await fixture(),
    html = f.markup();
  for (const id of ["signin-email", "signin-password", "signup-email", "signup-password"]) {
    assert.ok(html.includes(`for="${id}"`));
    assert.ok(html.includes(`id="${id}"`));
  }
  assert.equal(f.input("signin-email").props.autoComplete, "username");
  assert.equal(f.input("signup-email").props.autoComplete, "username");
});
test("typed synthetic passwords never enter React state, rerendered markup or Console diagnostics", async () => {
  const f = await fixture();
  f.signInElement.value = PASSWORD;
  f.signUpElement.value = PASSWORD + "_OTHER";
  f.render();
  assert.ok(
    f.slots.filter((s) => s.kind === "state").every((s) => !String(s.value).includes(PASSWORD)),
  );
  assert.ok(!f.markup().includes(PASSWORD));
  assert.ok(!/type="password"[^>]*\svalue=/.test(f.markup()));
  assert.equal(f.calls.console.length, 0);
});
for (const mode of ["signin", "signup"]) {
  test(
    mode + " submits only its own input value and clears both fields after success",
    async () => {
      const f = await fixture();
      f.signInElement.value = PASSWORD;
      f.signUpElement.value = PASSWORD + "_SIGNUP";
      await f.submit(mode);
      const call = f.calls[mode === "signin" ? "signIn" : "signUp"][0];
      assert.equal(call.email, EMAIL);
      assert.equal(call.password, mode === "signin" ? PASSWORD : PASSWORD + "_SIGNUP");
      assert.equal(f.signInElement.value, "");
      assert.equal(f.signUpElement.value, "");
      f.render();
      assert.equal(f.busy(), false);
      assert.equal(f.calls.successes.length, 1);
      assert.ok(
        !JSON.stringify([f.calls.errors, f.calls.successes, f.calls.console]).includes(PASSWORD),
      );
      if (mode === "signup") {
        assert.equal(call.options.emailRedirectTo, "http://127.0.0.1:8080/");
        assert.equal(f.calls.navigation.length, 0);
      } else assert.equal(f.calls.navigation[0].to, "/");
    },
  );
  for (const outcome of ["api-error", "throw-error", "throw-value"]) {
    test(
      mode + " " + outcome + " is sanitized, clears fields and restores pending state",
      async () => {
        const raw = { message: PASSWORD, cause: { password: PASSWORD } };
        const respond = async () => {
          if (outcome === "throw-error") throw Error(PASSWORD);
          if (outcome === "throw-value") throw raw;
          return { error: raw };
        };
        const f = await fixture({ [mode === "signin" ? "signIn" : "signUp"]: respond });
        f.signInElement.value = PASSWORD;
        f.signUpElement.value = PASSWORD;
        await f.submit(mode);
        f.render();
        assert.equal(f.busy(), false);
        assert.equal(f.signInElement.value, "");
        assert.equal(f.signUpElement.value, "");
        assert.equal(f.calls.errors.length, 1);
        assert.equal(f.calls.successes.length, 0);
        assert.equal(f.calls.navigation.length + f.calls.fullDocument.length, 0);
        assert.equal(f.calls.console.length, 0);
        assert.ok(!JSON.stringify(f.calls.errors).includes(PASSWORD));
      },
    );
  }
  test(mode + " never reads an API error's sensitive message property", async () => {
    const error = Object.defineProperty({}, "message", {
      get() {
        assert.fail("Raw error message must not be read");
      },
    });
    const f = await fixture({ [mode === "signin" ? "signIn" : "signUp"]: async () => ({ error }) });
    (mode === "signin" ? f.signInElement : f.signUpElement).value = PASSWORD;
    await f.submit(mode);
    assert.equal(f.calls.errors.length, 1);
  });
  test(mode + " missing password never calls the SDK", async () => {
    const f = await fixture();
    await f.submit(mode);
    assert.equal(f.calls.signIn.length + f.calls.signUp.length, 0);
    f.render();
    assert.equal(f.busy(), false);
  });
  test(mode + " clears the captured input even if it unmounts during submission", async () => {
    let finish;
    const pending = new Promise((resolve) => {
      finish = resolve;
    });
    const f = await fixture({ [mode === "signin" ? "signIn" : "signUp"]: () => pending });
    const input = mode === "signin" ? f.signInElement : f.signUpElement;
    input.value = PASSWORD;
    const task = f.submit(mode);
    f.detached(mode);
    finish({ error: null });
    await task;
    assert.equal(input.value, "");
  });
}
test("pending submissions are guarded synchronously across both forms", async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const f = await fixture({ signIn: () => pending });
  f.signInElement.value = PASSWORD;
  f.signUpElement.value = PASSWORD;
  const first = f.submit("signin");
  f.render();
  assert.equal(f.busy(), true);
  assert.ok(!f.markup().includes(PASSWORD));
  await f.submit("signin");
  await f.submit("signup");
  assert.equal(f.calls.signIn.length, 1);
  assert.equal(f.calls.signUp.length, 0);
  finish({ error: null });
  await first;
  f.render();
  assert.equal(f.busy(), false);
});
test("failed attempts can be retried with a newly entered password", async () => {
  let attempts = 0;
  const f = await fixture({ signIn: async () => ({ error: ++attempts === 1 ? {} : null }) });
  f.signInElement.value = PASSWORD;
  await f.submit("signin");
  f.render();
  f.signInElement.value = PASSWORD + "_RETRY";
  await f.submit("signin");
  assert.equal(f.calls.signIn.length, 2);
  assert.equal(f.calls.successes.length, 1);
});
test("successful dashboard login preserves native fresh-document return navigation", async () => {
  const f = await fixture({ returnTo: "/dashboard/applications" });
  f.signInElement.value = PASSWORD;
  await f.submit("signin");
  assert.equal(f.calls.fullDocument[0], "/dashboard/applications");
  assert.equal(f.calls.navigation.length, 0);
});
test("unsafe login returns retain the existing homepage fallback", async () => {
  const f = await fixture({ returnTo: "https://example.invalid" });
  f.signInElement.value = PASSWORD;
  await f.submit("signin");
  assert.equal(f.calls.navigation[0].to, "/");
  assert.equal(f.calls.fullDocument.length, 0);
});
test("already authenticated dashboard visits retain the existing redirect", async () => {
  const f = await fixture({ returnTo: "/dashboard/profile", user: { id: "synthetic-user" } });
  f.effects();
  assert.equal(f.calls.fullDocument[0], "/dashboard/profile");
});
test("existing OAuth request configuration remains unchanged", () => {
  const source = read("../routes/auth.tsx");
  assert.match(source, /signInWithOAuth\("google",\s*\{\s*redirect_uri: window.location.origin/);
  assert.doesNotMatch(source, /console\.(log|debug|info|warn|error)\s*\(/);
});
