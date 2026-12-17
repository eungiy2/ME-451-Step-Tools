# Graph Exporter Integration Plan

## Scope

The exporter turns a loaded STEP part into a JSON graph: B-Rep faces and
adjacency, authored PMI, and computed features/zones.

**3D reconstruction is not in scope.** Exact boundary curves, loop orientation,
mesh fallback, watertightness checks, and reconstruction belong to a separate
package.

B-Rep entities outside the core face graph are included only when both
conditions hold:

1. the entity exists in the source STEP file; and
2. the native runtime B-Rep graph exposes it.

“Runtime B-Rep graph” means the native OCCT topology derived from the loaded
STEP shape (`topologySource: "occt"`), not a tessellation-reconstructed mesh.
The checks are separate because native topology and STEP entity mapping can
diverge: a tessellation-only entity has no STEP source, and an unmapped STEP
entity has no runtime anchor.

If either condition fails, the entity is omitted. It is never synthesized.

## Goal

Emit one deterministic graph per loaded part, optimized for readability first:

```text
geometry  -> faces + face adjacency + surface type + convexity/dihedral
             + conditional solid/shell/loop/topologyEdge/vertex
pmi       -> datums, DRFs, dimensions, FCL literals, thread callouts
derived   -> features, thread features, tolerance zones, common datums
```

The graph stays minimal. Every added attribute has to earn its place by
answering an L0–L5 manufacturing question.

## Design principles

### 1. Readability first

- Keep natural field names. Do not use cryptic short keys.
- Group records by type instead of repeating `nodeType` / `layer`.
- Keep meaningful IDs (`BRepFace-3`, `tv-21`) and `stepped` (`#1837`).
- Remove fields that are inferable from the group, the ID, or another field.
- Use compact JSON for the artifact and a separate summary for human reading.

### 2. Three layers

| Layer | Node groups | Edge groups |
|---|---|---|
| `geometry` | `part`, `face`, `solid`, `shell`, `loop`, `topologyEdge`, `vertex` | `edge` |
| `pmi` | `datum`, `datumReferenceFrame`, `toleranceValue`, `dimension`, `threadCallout` | `appliesTo`, `datumOf`, `usesDRF`, `drfReferences` |
| `derived` | `feature`, `threadFeature`, `toleranceZone`, `commonDatum` | `defines`, `memberFace`, `threadRealizedBy` |

`layer` is a group-level concept, not a per-record field. PMI is authored, not
derived. Derived nodes carry `derivedFrom`.

### 3. Minimum graph first

The graph is the primary artifact. If a choice adds data without answering a
question, it loses. Reconstruction requirements must not expand the graph.

### 4. STEP-backed native B-Rep agreement

An entity is eligible for the geometry layer only when it is present in the
source STEP file and in the native runtime B-Rep graph.

- `face`: STEP face mapped to a runtime face.
- `edge`: two runtime faces share a B-Rep edge present in STEP.
- `solid`, `shell`, `loop`, `topologyEdge`, `vertex`: both STEP and native
  runtime B-Rep graph must expose the entity.

The native runtime B-Rep graph is the OCCT topology derived from the loaded STEP
shape, not the tessellation fallback. If either half is missing, omit it. There
is no placeholder and no tessellation-derived substitute.

Conditional B-Rep groups are not part of the default graph. They are emitted only
when `includeBrepTopology: true` is requested, so the default stays face-level.

### 5. Attach, don't merge

PMI records are separate nodes. `appliesTo` / `datumOf` / `usesDRF` /
`drfReferences` connect them to geometry. The exporter never copies a tolerance
value onto a face, never merges a datum into a feature, and never invents a
second mapping route beside `pmiTopologyReferences.ts`.

### 6. No guessing

`resolution` stays tri-state (`resolved` / `missing` / `ambiguous`). Missing and
ambiguous targets remain STEP entity IDs; `candidateRuntimeIds` is carried for
ambiguous cases. A proxy mapping is marked `proxy: true` and keeps its original
source entity IDs.

### 7. Provenance is part of the data

- `derivedFrom` says what a computed node consumed.
- `stepped` says which STEP entity a topology entity came from.
- `geometrySource` says whether geometry came from the OCCT kernel or the
  tessellation fallback.
- `resolution` / `resolutionReason` say how a PMI target was resolved.

`stableId` / `sharedEdgeStableId` are persistence metadata; they are not emitted
in this graph. Use a separate identity artifact if stable signatures are needed.

## Graph shape

```json
{
  "graphVersion": 2,
  "source": {
    "fileName": "part.stp",
    "fileSize": 123456,
    "schema": "AP242",
    "topologySource": "occt",
    "geometrySource": "occt",
    "geometryComplete": true,
    "options": { "brepTopology": false },
    "units": { "length": "mm", "area": "mm2", "angle": "deg" },
    "stableHash": "0x…",
    "nodeCount": 177,
    "edgeCount": 426
  },
  "nodes": {
    "part": [],
    "face": [],
    "datum": []
  },
  "edges": {
    "edge": [],
    "appliesTo": []
  }
}
```

Records omit `nodeType` and `layer`. The group key supplies both.

## Exporter architecture

```text
parsed STEP + OCCT result
        |
        v
buildGeometryNodes(input)
        |
        +--> buildConditionalBrepNodes(...)   (opt-in)
        |
        +--> buildAdjacencyEdges(...)
        |
        +--> buildPmiNodes(...)
        |
        +--> buildDerivedNodes(...)
        |
        v
groupAndSerialize(nodes, edges, source)
```

### Function responsibilities

| Function | Responsibility |
|---|---|
| `buildGeometryNodes` | `part`, `face`; face-level surface and convexity |
| `buildConditionalBrepNodes` | `solid`, `shell`, `loop`, `topologyEdge`, `vertex`, only with `includeBrepTopology` and the STEP/native condition |
| `buildAdjacencyEdges` | face-to-face `edge` records with convexity/dihedral and shared-edge identity |
| `buildPmiNodes` | datum/DRF/FCF/dimension/threadCallout; emits `appliesTo`, `datumOf`, `usesDRF`, `drfReferences` |
| `buildDerivedNodes` | feature/threadFeature/toleranceZone/commonDatum; emits `defines`, `memberFace`, `threadRealizedBy` |
| `groupAndSerialize` | groups by type, sorts records, asserts unique IDs, computes hash and counts |

## Geometry layer

### `part`

```json
{
  "id": "part-1",
  "name": "nist_ctc_01_asme1_ap242-e1",
  "schema": "AP242",
  "envelope": { "x": 60, "y": 40, "z": 10 },
  "pmiResolution": { "resolved": 12, "missing": 1, "ambiguous": 0 }
}
```

### `face`

```json
{
  "id": "BRepFace-3",
  "stepped": "#1837",
  "surfaceType": "cylinder",
  "area": 188.5,
  "convexity": "concave",
  "analytic": {
    "cylinder": {
      "axis": { "x": 0, "y": 0, "z": 1 },
      "center": { "x": 10, "y": 20, "z": 0 },
      "radius": 5.0
    }
  }
}
```

`surfaceType` is one of `plane`, `cylinder`, `cone`, `sphere`, `torus`,
`bspline`, `curved`, `other`. `edgeType` is one of `line`, `circle`, `ellipse`,
`other`.

### `edge`

```json
{
  "id": "adj-BRepEdge-3-BRepFace-0-BRepFace-1",
  "sourceId": "BRepFace-0",
  "targetId": "BRepFace-1",
  "edgeType": "circle",
  "convexity": "concave",
  "dihedralDeg": 90,
  "sharedEdgeId": "BRepEdge-3"
}
```

The edge ID must be unique when multiple B-Rep edges connect the same face pair.
`sharedEdgeId` is the underlying B-Rep edge identity; no separate
`topologyEdgeId` is emitted.

### Conditional groups

| Group | Fields |
|---|---|
| `solid` | `id`, `shellIds` |
| `shell` | `id`, `faceIds`, `closed` |
| `loop` | `id`, `faceId`, `edgeIds` |
| `topologyEdge` | `id`, `stepped?`, `vertices`, `faces`, `curveType` |
| `vertex` | `id`, `stepped?`, `point` |

These groups are emitted only with `includeBrepTopology: true` and only when the
entity is in both the STEP file and the native runtime B-Rep graph.

## Convexity and dihedral

Kernel-first:

- `face.convexity` comes from the OCCT face classification when the native
  wrapper provides it.
- `edge.convexity` and `edge.dihedralDeg` come from the kernel contacts
  evaluated at the exact edge midpoint.

Fallback:

- when kernel attributes are absent, `src/utils/cylinderFit.ts` and
  `src/utils/convexity.ts` reconstruct the same values from tessellation;
- partial cylinders use the fitted axis and radius, never a bounding-box center;
- `geometrySource` records which path produced the value.

## PMI and thread plan

### PMI resolution

`appliesTo` and `datumOf` reuse `pmiTopologyReferences.ts` exactly:

| Outcome | Target |
|---|---|
| `resolved` | runtime `BRepFace-*` / `BRepEdge-*` / thread target |
| `missing` | `#stepId`, preserved |
| `ambiguous` | `#stepId` plus `candidateRuntimeIds` |

Never pick a candidate for a missing or ambiguous target. `targetKind` is not
emitted; infer it from the target ID.

### Thread model

A thread is not geometry unless the file contains actual helical B-Rep.

| STEP representation | Graph group | Layer |
|---|---|---|
| semantic thread designation/callout | `threadCallout` | `pmi` |
| actual helical B-Rep | `face` | `geometry` |
| thread feature recognized from cylindrical faces | `threadFeature` | `derived` |
| cosmetic thread curves (`GEOMETRIC_CURVE_SET`) | `threadFeature` with `proxy: true` | `derived` |

Resolution rule for cosmetic threads:

```text
GEOMETRIC_CURVE_SET
  -> extract circle/line geometry (center, axis, radius)
  -> find cylindrical faces with matching axis line + radius + axial span
  -> one candidate      -> resolved (proxy)
  -> multiple candidates-> coaxial feature / threadFeature
  -> no candidate       -> missing (preserve #stepId)
```

The result carries `mappedFrom: "GEOMETRIC_CURVE_SET"` and `proxy: true`. The
original `#stepId` remains in `sourceEntityIds`.

## Derived layer

| Group | `derivedFrom` | Fields |
|---|---|---|
| `feature` | `geometry` | axis, center, diameters, depth, coverage |
| `threadFeature` | `geometry+pmi` | axis, nominal diameter, pitch, proxy, source entity IDs |
| `toleranceZone` | `pmi` or `geometry+pmi` | shape, size, projected height, related-to-DRF, modifiers |
| `commonDatum` | `pmi` | label, members |

`memberFaces` is not emitted; membership is carried by `memberFace` edges.
Feature nodes remain structural evidence only. Semantic labels (hole,
counterbore, fillet) are left to downstream consumers.

## Determinism and identity plan

1. Make `edge` IDs unique. `edge-<faceA>-<faceB>` is not unique when two B-Rep
   edges connect the same face pair.
2. Use `adj-<sharedEdgeId>-<faceA>-<faceB>`.
3. Assert node/edge ID uniqueness during serialization.
4. Sort node groups by name and records by `id`.
5. Sort edge groups by name and records by `(sourceId, targetId, precedence)`.
6. Precision: 6 significant digits.
7. No timestamps. `stableHash` covers sorted group identities.
8. `stepped` is the readable STEP identity; stable signatures are not emitted.

## Verification plan

```text
npm run verify:graph                 # cube, determinism, negative control
npm run verify:graph:kernel          # kernel geometry attributes
npm run verify:convexity             # pure-geometry checks
npm run verify:kernel:corpus         # kernel geometry coverage
```

### Checks

- cube: 6 faces, 12 adjacency edges, 12 convex ~90° dihedrals;
- all NIST AP242 fixtures exported, plus one AP203 negative control;
- AP203 control: geometry only, no PMI/derived;
- missing/ambiguous PMI: target stays `#stepId`, no guessed face;
- cosmetic thread: `threadFeature` is `proxy: true`, original `#stepId`
  preserved;
- conditional B-Rep groups: emitted only with `includeBrepTopology: true` and
  only when STEP and native runtime B-Rep both provide them;
- degraded output is flagged with `geometrySource: "ts"` and
  `geometryComplete: false`;
- double export is byte-identical;
- no node or edge ID collisions.

## Implementation phases

### Phase 0 — Readable graph shape

- [x] Group nodes and edges by type.
- [x] Omit per-record `nodeType` and `layer`.
- [x] Remove `stepMapped`, `memberFaces`, `targetKind`, `unit`, and
      `topologyEdgeId`.
- [x] Omit default `false` / `null` values.
- [x] Omit `stableId` / `sharedEdgeStableId` from the graph.
- [x] Keep `derivedFrom` on derived nodes only.
- [x] Group-aware audit and verification scripts.

### Phase 1 — PMI layer

- [x] Add `layer`/group metadata to PMI nodes.
- [x] Add `targetKind` internally, omitted from the serialized record.
- [x] Preserve `#stepId` and candidate IDs.
- [ ] Add `threadCallout` when the STEP file has a semantic designation.

### Phase 2 — Derived layer

- [x] Add `derivedFrom` to feature/zone/commonDatum.
- [ ] Add `threadFeature` proxy resolution.
- [ ] Add thread resolution tests on ctc_04/ftc_10/stc_10.

### Phase 3 — Conditional B-Rep groups

- [x] Add `solid`, `shell`, `loop`, `topologyEdge`, `vertex` behind
      `includeBrepTopology`.
- [x] Emit only when both STEP and native runtime B-Rep graph provide them.
- [x] Assert omissions are not represented as placeholders.

### Phase 4 — Identity

- [x] Fix duplicate edge IDs with `adj-<sharedEdgeId>-<faceA>-<faceB>`.
- [x] Assert unique node/edge IDs.
- [ ] Move stable signatures to a separate identity artifact.

### Phase 5 — Final verification

- [x] `npm run lint`
- [x] `npm run build`
- [x] `npm run verify:graph`
- [x] `npm run verify:graph:kernel`
- [ ] Re-export all fixtures and compare determinism (2 known importer failures remain).
- [ ] Spot-check feature inventory against NIST documentation.

## Out of scope

The following belong to a separate reconstruction package:

- exact boundary curves and loop orientation;
- shell/solid grouping beyond the conditional groups;
- mesh fallback and tessellation geometry;
- 3D reconstruction and watertightness checks;
- `stableId` persistence metadata.

## Student Plan alignment

The Student Plan is the primary scope.

| Task 2 requirement | Plan |
|---|---|
| face node per face, edge per shared topological edge | `face` group + `edge` group |
| face/edge convexity + dihedral | `convexity`, `dihedralDeg` |
| surface type per node | `surfaceType` incl. `bspline` |
| edge type | `edgeType` line/circle/ellipse/other |
| PMI records with typed attributes | `datum`, `datumReferenceFrame`, `toleranceValue`, `dimension`, `threadCallout` |
| PMI edges to exact faces/edges | `appliesTo`, `datumOf` via `pmiTopologyReferences.ts` |
| preserve unresolved/ambiguous | `resolution` + `resolutionReason` + `candidateRuntimeIds` |
| versioned JSON + summary | `graphVersion`, one JSON + `.summary.txt` per part |
| deterministic | fixed precision, sorted output, no timestamp |
| node-per-face vs node-per-feature | face-level geometry, derived `feature` |
| tolerance values vs zones | `toleranceValue` + derived `toleranceZone` |
| DRF without a tree | shared DRF + ordered `drfReferences` |
| minimum graph | core face/adjacency/PMI/derived; conditional topology opt-in |
| AP203 negative control | geometry-only fixture |
| lint/build | final verification phase |

## Relationship to the roadmap and Student Plan

- The graph preserves Student Plan Task 2’s minimum-graph requirement.
- Feature nodes remain `derived`; they never overwrite STEP semantics or
  collapse real face boundaries (roadmap item 3).
- Stable IDs and `stepped` provenance support the future PMI-editing foundation
  (roadmap item 2).
- Native and tessellation identity paths stay separate; `geometrySource`
  records which one produced a geometry field.

## Deliverables

- `docs/GRAPH_SPEC.md` — graph schema.
- `docs/EXPORT_GRAPH_PLAN.md` — this implementation plan.
- Grouped exporter with geometry, PMI, and derived layers.
- Conditional B-Rep groups gated by `includeBrepTopology`.
- Updated audit and verification scripts.
