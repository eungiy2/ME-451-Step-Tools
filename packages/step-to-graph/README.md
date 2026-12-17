# step-to-graph

Convert **STEP (AP203 / AP214 / AP242)** files into a **versioned JSON graph** — part geometry, faces, features (holes/counterbores), GD&T (PMI), and STEP→B-Rep topology references.

Extracted from the ["STEP Tools"](https://github.com/eungiy2/ME-451-Step-Tools) viewer project. The output schema follows the parent repo's `docs/EXPORT_GRAPH_PLAN.md` / `docs/GRAPH_SPEC.md`.

Highlights:

- **Deterministic output** — canonical 6-digit numbers, sorted nodes/edges, stable topology hashes, no timestamps; every export is asserted byte-identical across runs.
- **Minimal graph** - a substrate of face nodes + face-adjacency edges with convexity/dihedral, plus derived feature nodes and attached PMI nodes (values, zones, datums, DRFs). No tessellation vertex dumps.
- **Kernel-aware geometry** — when fed OCCT-native topology from the project's custom wrapper, exact analytic surface parameters, face convexity, and per-adjacency dihedral are computed **inside the Open CASCADE kernel** (`source.kernelGeometry: true`). Otherwise the TypeScript tessellation fallback is used.

## Install

```bash
npm install step-to-graph
```

Runtime dependency: [`occt-import-js`](https://www.npmjs.com/package/occt-import-js) (Open Cascade wasm tessellator, ~tens of MB). Everything runs offline in Node ≥ 18.

## CLI

```bash
npx step-to-graph fixture.stp                          # → fixture.graph.json
npx step-to-graph fixture.stp -o out/result.json
npx step-to-graph fixture.stp --schema AP242 --no-verify
```

```
step-to-graph <input.stp> [-o out.json] [options]

  -o, --out <path>           output .graph.json path (default: <input>.graph.json)
  -d, --deflection <mm>      linear tessellation deflection (default 0.1)
      --angular-deflection   angular tessellation deflection (default 0.1)
      --schema <AP203|AP242> part schema override (auto-detects PMI otherwise)
      --brep-topology        include solid/shell/loop/topologyEdge/vertex groups
      --no-verify            skip the byte-identical double-run determinism check
  -h, --help                 show this help
```

Each export is run twice and asserted byte-identical (determinism), unless `--no-verify`.
The CLI writes compact JSON; use the library and re-serialize if you want indentation.

## Library API

```ts
import { stepToGraph } from "step-to-graph";

// From a file path
const graph = await stepToGraph("fixture.stp", { schema: "AP242" });

// From raw bytes
const bytes = await fs.readFile("fixture.stp");
const graph2 = await stepToGraph(new Uint8Array(bytes), { fileName: "fixture.stp" });

const json = JSON.stringify(graph, null, 2);
```

`stepToGraph(input, options)` accepts `fileName`, `schema`, `linearDeflection`, `angularDeflection`, an optional pre-built `occtInstance` (reuse one to avoid re-allocating the wasm module), and `includeBrepTopology` to add the conditional B-Rep groups.

### Lower-level pipeline

All stages are exported separately so you can reuse or reorder them:

```ts
import {
  parseStepFile,                    // STEP text → parsed semantics (pure TS)
  loadLocalOcct,                    // offline OCCT wasm instance
  loadOcct,                         // loader with topology-mode / wrapper URL
  parseStepWithOcct,                // bytes → B-Rep meshes/edges/topology
  normalizeOcctMeshTopology,        // validate + normalize OCCT payloads
  autoGenerateFaceMapping,          // STEP entity → BRepFace mapping
  enrichPmiTopologyReferences,      // resolve datums/tolerances to topology
  exportGraph,                      // everything → versioned JSON graph
  buildConditionalBrepNodes,        // opt-in solid/shell/loop/topologyEdge/vertex
} from "step-to-graph";
```

The graph geometry math (`fitCylinder`, `computeAreaWeightedNormal`, `computeFaceConvexity`, `computeAdjacencyDihedral`, …) is exported too and works standalone on `positions`/`normals`/`indices`.

### Opting into OCCT-kernel geometry

The one-call `stepToGraph`/CLI pipeline is **self-contained and offline**: it tessellates with the stock `occt-import-js` wrapper, and geometric attributes (surface type, convexity, dihedral) come from the TypeScript fits against the mesh (`source.kernelGeometry: false`).

To get **kernel-derived geometry**, run the pipeline directly and point `parseStepWithOcct` at a Node-importable build of the custom OCCT wrapper (the project publishes `occt-import-js.node.mjs` for this; the wrapper must export the kernel graph attributes — exact analytic surfaces, in-kernel face convexity, per-edge midpoint/normals/contacts):

```ts
import { parseStepFile, parseStepWithOcct, autoGenerateFaceMapping,
         enrichPmiTopologyReferences, exportGraph } from "step-to-graph";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const pathToWrapper = pathToFileURL("occt-import-js.node.mjs").toString();
const bytes = new Uint8Array(fs.readFileSync("fixture.stp"));
const text = new TextDecoder("utf-8").decode(bytes);

const parsedBase = parseStepFile("fixture.stp", text);
const occtResult = await parseStepWithOcct(bytes, { topologyMode: "native", nativeWrapperUrl: pathToWrapper });
const faceMapping = autoGenerateFaceMapping(occtResult.meshes, text);
const parsed = enrichPmiTopologyReferences(parsedBase, occtResult, faceMapping);
const graph = exportGraph({ parsed, occtResult, faceMapping, partMetadata: { schema: "AP242" } });

console.log(graph.source.kernelGeometry); // true
```

With kernel attributes present:

- `face.analytic` holds the **exact** OCCT surface primitive parameters (`plane` normal+point, `cylinder` axis+center+radius, `cone`, `sphere`, `torus`) instead of tessellation fits;
- `face.convexity` and each `edge` `convexity`/`dihedralDeg` are computed **in-kernel** (exact outward surface normals at the edge midpoint + an interior-side probe) rather than by TS math;
- `source.geometrySource` is `"occt"` and the `source` block reports `kernelGeometry: true`.

When the attributes are absent (stock wrapper / tessellation mode), every derivation falls back to the TS math and `geometrySource` is `"ts"`. The graphs stay byte-deterministic in both modes.

## Output shape

Nodes and edges are grouped by type. The group key carries the record type, so
records do not repeat `nodeType` or `layer`. Records use natural field names.

```jsonc
{
  "graphVersion": 2,
  "source": {
    "fileName": "fixture.stp",
    "fileSize": 123456,
    "schema": "AP242",
    "topologySource": "occt",          // or "tessellation"
    "geometrySource": "occt",          // or "ts"
    "geometryComplete": true,
    "kernelGeometry": true,            // all edge classifications from the OCCT kernel
    "options": { "brepTopology": false },
    "units": { "length": "mm", "area": "mm2", "angle": "deg" },
    "stableHash": "…",                 // FNV-1a over sorted node/edge identities
    "nodeCount": 187,
    "edgeCount": 426
  },
  "nodes": {
    "part": [
      { "id": "part-1", "name": "fixture.stp", "schema": "AP242", "envelope": {…}, "pmiResolution": {…} }
    ],
    "face": [
      { "id": "BRepFace-0", "stepped": "#764", "surfaceType": "cylinder", "area": 1963.5,
        "convexity": "concave",
        "analytic": { "cylinder": { "axis": {…}, "center": {…}, "radius": 12.5, "length": 50 } } }
    ],
    "feature": [
      { "id": "feat-1", "derivedFrom": "geometry", "provenance": "geometry",
        "axis": {…}, "center": {…}, "diameters": [25], "depth": 50, "coverage": 0.97 }
    ],
    "toleranceValue": [], "toleranceZone": [], "datum": [], "datumReferenceFrame": [], "dimension": []
  },
  "edges": {
    "edge": [
      { "id": "adj-BRepEdge-1-BRepFace-0-BRepFace-1",
        "sourceId": "BRepFace-0", "targetId": "BRepFace-1",
        "edgeType": "line", "convexity": "concave", "dihedralDeg": 180,
        "sharedEdgeId": "BRepEdge-1" }
    ],
    "memberFace": [], "appliesTo": [], "datumOf": [], "defines": [], "usesDRF": [], "drfReferences": []
  }
}
```

Redundant and inferable fields are omitted:

- `layer` and `nodeType` come from the group key;
- `stepMapped` is implied by the presence of `stepped`;
- `memberFaces` is implied by `memberFace` edges;
- `unit` comes from `source.units`;
- default `false` / `null` values are omitted;
- `stableId` / `sharedEdgeStableId` are persistence metadata and are not part
  of the graph.

See the parent repo's `docs/GRAPH_SPEC.md` for the full node/edge schema and design rationale.

## Notes & limitations

- **Known upstream importer exclusions** (occt-import-js 0.0.23): `nist_stc_07_asme1_ap242-e3` and `nist_ftc_08_asme1_ap242-e1-tg` cannot be meshed and produce no graph.
- Feature nodes currently group **coaxial concave cylinders** into structural features (`provenance: "geometry"`); semantic labels (hole, counterbore, fillet) are left to downstream consumers. Cone/sphere/torus faces carry exact geometry but are not aggregated into features in this version.
- PMI topology references resolve to `resolved` / `missing` / `ambiguous` explicitly and are never guessed.

## Development

```bash
npm install
npm run build        # tsup → dist/ (ESM + CJS + .d.ts)
npm test             # cube-fixture end-to-end verification (determinism + invariants)
npm run typecheck
npm publish          # runs build + test via prepublishOnly
```

## License

MIT