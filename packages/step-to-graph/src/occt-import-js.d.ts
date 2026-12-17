/**
 * Ambient type for `occt-import-js` — the package ships plain JS/wasm with no
 * bundled declarations. The factory returns an OCCT instance whose shape is
 * consumed dynamically (mirrors how the source project treats it).
 */
declare module "occt-import-js" {
  type OcctFactory = (options: { locateFile: (name: string) => string }) => Promise<any>;
  const factory: OcctFactory;
  export default factory;
}