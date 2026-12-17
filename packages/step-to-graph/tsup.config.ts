import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    cli: "src/cli.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  target: "es2022",
  outDir: "dist",
  splitting: false,
  // `occt-import-js` ships a large wasm bundle that must stay external so it
  // resolves from the consumer's node_modules at runtime.
  external: ["occt-import-js"],
});