/**
 * Node-only helpers for loading `occt-import-js` (standard tessellation
 * wrapper) with a filesystem locateFile, so the CLI runs fully offline.
 *
 * The wasm assets are resolved relative to the *installed* `occt-import-js`
 * package (not the process CWD), which is what makes this published-package
 * safe no matter where it is invoked from.
 *
 * Module-base detection is dual-safe: the CommonJS bundle has a real
 * `__filename`, the ESM bundle uses `import.meta.url`. The `typeof` guard
 * keeps both branches from crashing in the other format.
 */
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

declare const __filename: string | undefined;

const moduleBase = typeof __filename === "string" ? __filename : import.meta.url;
const require = createRequire(moduleBase);

export async function loadLocalOcct(): Promise<any> {
  const occtModule: any = await import("occt-import-js");
  const factory = occtModule.default || occtModule;
  if (typeof factory !== "function") {
    throw new Error("occt-import-js does not expose an emscripten factory");
  }
  const packageJsonPath = require.resolve("occt-import-js/package.json");
  const packageDir = path.dirname(packageJsonPath);
  return factory({
    locateFile: (name: string) =>
      pathToFileURL(path.join(packageDir, "dist", name)).toString(),
  });
}