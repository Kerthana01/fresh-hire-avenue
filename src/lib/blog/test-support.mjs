// Existing Node VM convention. All requests are synthetic; no live server or database.
import { existsSync, readFileSync } from "node:fs";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";
const base = new URL("../../", import.meta.url);
export const development = { DEV: true, PROD: false, MODE: "development" };
export const production = { DEV: false, PROD: true, MODE: "production" };
export const localUrl = new URL("http://127.0.0.1:8080/blog");
export const source = (path) => readFileSync(new URL(path, base), "utf8");
export async function loadBlog(
  file,
  { definitions = {}, env = development, globals = {}, dynamic, append = "" } = {},
) {
  definitions = { "@/components/advertising/AdSlot": { AdSlot: () => null }, ...definitions };
  const context = createContext({ URL, Request, Response, Headers, ...globals });
  const cache = new Map();
  function resolve(name, parent) {
    if (Object.hasOwn(definitions, name)) return name;
    let id;
    if (name.startsWith("@/")) id = name.slice(2);
    else if (name.startsWith("."))
      id = new URL(name, new URL(parent, base)).pathname.slice(base.pathname.length);
    else throw Error("Unexpected offline dependency: " + name);
    if (existsSync(new URL(id, base))) return id;
    for (const suffix of [".ts", ".tsx"])
      if (existsSync(new URL(id + suffix, base))) return id + suffix;
    throw Error("Missing offline source: " + id);
  }
  function synthetic(values, id) {
    return new SyntheticModule(
      Object.keys(values),
      function () {
        for (const [key, value] of Object.entries(values)) this.setExport(key, value);
      },
      { context, identifier: id },
    );
  }
  function get(id) {
    if (cache.has(id)) return cache.get(id);
    const m = Object.hasOwn(definitions, id)
      ? synthetic(definitions[id], id)
      : new SourceTextModule(
          ts.transpileModule(source(id) + (id === file ? append : ""), {
            compilerOptions: {
              module: ts.ModuleKind.ESNext,
              target: ts.ScriptTarget.ES2022,
              jsx: ts.JsxEmit.ReactJSX,
            },
          }).outputText,
          {
            context,
            identifier: id,
            initializeImportMeta(meta) {
              meta.env = env;
            },
            importModuleDynamically: async (name, parent) => {
              const override = dynamic ? await dynamic(name) : undefined;
              const module = override
                ? synthetic(override, name)
                : get(resolve(name, parent.identifier));
              if (module.status === "unlinked") await module.link(linker);
              if (module.status === "linked") await module.evaluate();
              return module;
            },
          },
        );
    cache.set(id, m);
    return m;
  }
  const linker = (name, parent) => get(resolve(name, parent.identifier));
  const module = get(file);
  await module.link(linker);
  await module.evaluate();
  return module.namespace;
}
