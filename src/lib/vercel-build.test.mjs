// Offline deployment-contract checks; hosted execution needs separate approval.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const rootFile = (name) => JSON.parse(readFileSync(new URL("../../" + name, import.meta.url)));
const manifest = rootFile("package.json");
const config = rootFile("vercel.json");

test("Vercel installs the frozen Bun lockfile and builds with the approved Bun release", () => {
  assert.equal(manifest.packageManager, "bun@1.4.5");
  assert.equal(config.installCommand, `bunx ${manifest.packageManager} install --frozen-lockfile`);
  assert.equal(config.buildCommand, `bunx ${manifest.packageManager} run build`);
  assert.equal(manifest.scripts.build, "vite build");
  assert.ok(manifest.overrides["eslint>cross-spawn"]);
});

test("branch build configuration keeps Node 22 and does not override environment or document protections", () => {
  assert.equal(manifest.engines.node, "22.x");
  assert.equal(config.$schema, "https://openapi.vercel.sh/vercel.json");
  assert.deepEqual(Object.keys(config).sort(), ["$schema", "buildCommand", "installCommand"]);
  assert.equal(config.bunVersion, undefined);
});
