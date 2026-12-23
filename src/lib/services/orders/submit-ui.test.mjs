// Real component event handlers with existing VM/hook conventions. No DOM automation/network.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as jsx from "react/jsx-runtime";
import { load } from "./test-support.mjs";
import { loadBlog, development } from "../../blog/test-support.mjs";

const { serverCatalogue } = await load("catalogue.server.ts");
const offering = serverCatalogue().find((o) => o.key === "resume-creation:fresher");
const valid = {
  offering: offering.key,
  name: "CA2 Test Customer",
  email: "ca2.fresher.s1@example.invalid",
  requirements: "Fictional resume creation test for a software fresher.",
  acceptance: true,
  fictional: true,
};
const nodes = (node) =>
  !node || typeof node !== "object"
    ? []
    : Array.isArray(node)
      ? node.flatMap(nodes)
      : [node, ...nodes(node.props?.children)];
async function fixture(draft = valid) {
  const state = [],
    calls = [],
    focused = [],
    errors = [];
  let index = 0;
  const session = { state: { receipt: null }, submit: async (input) => calls.push(input) };
  const module = await loadBlog("components/services/ServiceOrderControls.tsx", {
    env: development,
    definitions: {
      "react/jsx-runtime": jsx,
      react: {
        useEffect() {},
        useRef: (initial) => ({ current: initial }),
        useState(initial) {
          const slot = index++;
          if (!(slot in state)) state[slot] = initial;
          return [
            state[slot],
            (value) => {
              state[slot] = value;
            },
          ];
        },
      },
      "@/components/ui/button": { Button: "button" },
      "./useServiceOrders": {
        useServiceOrders: () => ({
          state: {
            phase: "ready",
            enabled: true,
            receipt: null,
            offerings: [offering],
            message: "Ready",
          },
          session,
        }),
      },
    },
  });
  const props = {
    readDraft: () => draft,
    onErrors: (value) => errors.push(value),
    formRef: {
      current: { querySelector: (selector) => ({ focus: () => focused.push(selector) }) },
    },
  };
  const render = () => {
    index = 0;
    return module.ServiceOrderControls(props);
  };
  nodes(render())
    .find((n) => n.type === "input")
    .props.onChange({ target: { checked: true } });
  const click = async () => {
    nodes(render())
      .find((n) => n.type === "button")
      .props.onClick();
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { render, click, calls, focused, errors, state };
}

for (const [name, change, expectedField, selector] of [
  ["missing name", { name: "" }, "name", "preview-name"],
  ["invalid email", { email: "not-an-email" }, "email", "preview-email"],
  ["nonfictional email", { email: "synthetic@example.com" }, "email", "preview-email"],
  ["missing preview scope", { acceptance: false }, "acceptance", "preview-acceptance"],
  ["missing fictional acknowledgement", { fictional: false }, "fictional", "preview-fictional"],
  [
    "overlong requirements",
    { requirements: "x".repeat(1001) },
    "requirements",
    "preview-requirements",
  ],
])
  test("submit identifies and focuses " + name + " without a request", async () => {
    const f = await fixture({ ...valid, ...change });
    await f.click();
    assert.equal(f.calls.length, 0);
    assert.equal(typeof f.errors[0][expectedField], "string");
    assert.equal(f.state[0], f.errors[0][expectedField]);
    assert.deepEqual(f.focused, [`[name="${selector}"]`]);
    if (expectedField !== "email") assert.doesNotMatch(f.state[0], /email address/);
    assert.doesNotMatch(f.state[0], /CA2 Test Customer|synthetic@example.com|x{30}/);
  });

test("the exact valid fixture invokes the real submission control once with server versions", async () => {
  const f = await fixture();
  await f.click();
  assert.equal(f.calls.length, 1);
  const input = JSON.parse(JSON.stringify(f.calls[0]));
  assert.equal(input.offering, offering.key);
  assert.equal(input.name, valid.name);
  assert.equal(input.catalogueVersion, offering.catalogueVersion);
  assert.equal(input.policyVersion, offering.policyVersion);
  assert.equal(input.acceptance, true);
  assert.equal(input.fictional, true);
  assert.equal(Object.hasOwn(input, "price"), false);
  assert.equal(Object.hasOwn(input, "paymentState"), false);
});
