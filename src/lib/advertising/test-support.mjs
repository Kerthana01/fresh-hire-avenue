// Existing Node VM convention; synthetic data only, no browser/server/network.
import { readFileSync } from "node:fs";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import ts from "typescript";

const base = new URL("../../", import.meta.url);
export async function loadAdvertising(
  file,
  { env = {}, definitions = {}, globals = {}, append = "" } = {},
) {
  const context = createContext({ URL, Headers, Request, Response, ...globals });
  const cache = new Map();
  function get(id) {
    if (cache.has(id)) return cache.get(id);
    let module;
    if (Object.hasOwn(definitions, id)) {
      const values = definitions[id];
      module = new SyntheticModule(
        Object.keys(values),
        function () {
          for (const [key, value] of Object.entries(values)) this.setExport(key, value);
        },
        { context, identifier: id },
      );
    } else {
      const source = readFileSync(new URL(id, base), "utf8") + (id === file ? append : "");
      module = new SourceTextModule(
        ts.transpileModule(source, {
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
          importModuleDynamically() {
            throw Error("Unexpected dynamic import");
          },
        },
      );
    }
    cache.set(id, module);
    return module;
  }
  const module = get(file);
  await module.link((name, parent) => {
    if (Object.hasOwn(definitions, name)) return get(name);
    if (name.startsWith("@/")) return get(name.slice(2) + ".ts");
    if (!name.startsWith(".")) throw Error("Unexpected dependency: " + name);
    const path = new URL(name, new URL(parent.identifier, base));
    const relative = path.pathname.slice(base.pathname.length);
    return get(/\.[mc]?[jt]sx?$/.test(relative) ? relative : relative + ".ts");
  });
  await module.evaluate();
  return module.namespace;
}

export const advertisingDocuments = await loadAdvertising("lib/advertising/documents.ts");
