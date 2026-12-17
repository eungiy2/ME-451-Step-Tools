# Graph Specification

## Scope

The exporter emits one JSON graph per loaded part: B-Rep faces and adjacency,
authored PMI, and computed features/zones.

The graph is optimized for model readability first: natural field names,
consistent grouping, and meaningful IDs. Redundant or inferable fields are
omitted. 3D reconstruction is out of scope and belongs to a separate package.

## Producing graphs

```text
npm run export:graphs     # one <part>.graph.json per fixture
npm run verify:graph      # cube end-to-end + determinism + negative control
npm run verify:graph:kernel
```

In the app, **Export Graph** downloads `<part>.graph.json` for the currently
loaded part.

## Graph shape

Nodes and edges are grouped by type. The group key carries `nodeType` /
`edgeType`, so records do not repeat it.

```json
{
  "graphVersion": 2,
  "source": { },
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

Rules:

- `nodes` is an object keyed by node type.
- `edges` is an object keyed by edge type.
- A record does not repeat `nodeType` or `layer`; both are implied by its group.
- Records keep natural field names. No cryptic short keys.
- Arrays preserve deterministic order within each group.

## Conventions

- Every node has `id`. Every edge has `id`, `sourceId`, and `targetId`.
- `stepped` maps a topology entity to its STEP entity (for example `#1837`).
  Its presence also means the entity is STEP-mapped.
- `stableId` / `sharedEdgeStableId` are not emitted in this graph. They are
  persistence metadata and belong in a separate identity artifact.
- `derivedFrom` is kept on derived nodes because it explains the computation.
  It is omitted from derived edges, where the edge type already implies it.
- Absent booleans mean `false` (`basic`, `reference`, `statistical`,
  `stepMapped`, ...). Absent `material` means `null`.
- Units are declared once in `source.units`; records do not repeat `unit`.
- Scalars use 6 significant digits.
- No timestamp is stored in the graph.

## Layers

`layer` is a group-level concept, not a per-record field.

| Layer | Node groups | Edge groups |
|---|---|---|
| `geometry` | `part`, `face`, `solid`, `shell`, `loop`, `topologyEdge`, `vertex` | `edge` |
| `pmi` | `datum`, `datumReferenceFrame`, `toleranceValue`, `dimension`, `threadCallout` | `appliesTo`, `datumOf`, `usesDRF`, `drfReferences` |
| `derived` | `feature`, `threadFeature`, `toleranceZone`, `commonDatum` | `defines`, `memberFace`, `threadRealizedBy` |

## Inclusion rule

B-Rep entities outside the core face graph are included only when both
conditions hold:

1. the entity is present in the source STEP file; and
2. the native runtime B-Rep graph exposes it.

“Runtime B-Rep graph” means the native OCCT topology derived from the loaded
STEP shape (`topologySource: "occt"`), not a tessellation-reconstructed mesh.
The checks are separate: a runtime entity without a STEP source is synthetic and
is omitted; a STEP entity without a runtime mapping is unmapped and is omitted.

If either condition fails, the entity is omitted. It is never synthesized.

`stepped` is mapping metadata, not an eligibility condition. A native B-Rep
entity without a `stepped` mapping is still emitted; the absence of `stepped`
means `stepMapped: false`.

Conditional `solid`, `shell`, `loop`, `topologyEdge`, and `vertex` groups are
not emitted by default. `includeBrepTopology: true` opts in. The default graph
stays face-level.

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

`material` is present only when supplied; its absence means `null`.
`entityCounts` is not emitted; counts are derivable from the groups.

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
      "radius": 5.0,
      "length": 6.0
    }
  }
}
```

`surfaceType` is one of `plane`, `cylinder`, `cone`, `sphere`, `torus`,
`bspline`, `curved`, `other`. `analytic` contains at most one of `plane`,
`cylinder`, `cone`, `sphere`, `torus`. It is omitted when an exact primitive or
deterministic fit is unavailable.

`geometrySource` is emitted per face only when it differs from
`source.geometrySource`.

### `edge`

`edge` is a face-to-face adjacency relation, not a B-Rep edge node.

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

`edgeType` is one of `line`, `circle`, `ellipse`, `other`. The `id` is unique
even when multiple B-Rep edges connect the same face pair. `sharedEdgeId` is the
underlying B-Rep edge identity; no separate `topologyEdgeId` is emitted.

### Conditional groups

These groups are eligible only under the inclusion rule and are emitted only
with `includeBrepTopology: true`.

| Group | Fields |
|---|---|
| `solid` | `id`, `shellIds` |
| `shell` | `id`, `faceIds`, `closed` |
| `loop` | `id`, `faceId`, `edgeIds` |
| `topologyEdge` | `id`, `stepped?`, `vertices`, `faces`, `curveType` |
| `vertex` | `id`, `stepped?`, `point` |

```json
{
  "solid": [{ "id": "solid-1", "shellIds": ["shell-1"] }],
  "shell": [{ "id": "shell-1", "faceIds": ["BRepFace-0", "BRepFace-1"], "closed": true }],
  "loop": [{ "id": "BRepLoop-0", "faceId": "BRepFace-0", "edgeIds": ["BRepEdge-3", "BRepEdge-4"] }],
  "topologyEdge": [{
    "id": "BRepEdge-3",
    "stepped": "#456",
    "vertices": ["BRepVertex-1", "BRepVertex-2"],
    "faces": ["BRepFace-0", "BRepFace-1"],
    "curveType": "circle"
  }],
  "vertex": [{ "id": "BRepVertex-1", "stepped": "#789", "point": { "x": 1, "y": 2, "z": 3 } }]
}
```

No exact boundary curves, loop orientation, shell/solid grouping beyond these
fields, or mesh fallback is emitted here.

## PMI layer

### `datum`

```json
{ "id": "d-A", "identifier": "A", "entityId": "#312", "datumType": "cylinder_axis" }
```

### `datumReferenceFrame`

```json
{ "id": "drf-2", "entityId": "#52", "label": "A | B | C", "constraints": [3, 2, 2] }
```

### `toleranceValue`

```json
{
  "id": "tv-21",
  "entityId": "#460",
  "type": "Position",
  "symbol": "⌖",
  "value": 0.5,
  "category": "Location",
  "materialCondition": "MMC"
}
```

`unit` is omitted; `source.units` applies. `statistical` is omitted when false.

### `dimension`

```json
{
  "id": "dim-7",
  "entityId": "#2881",
  "entityType": "…",
  "kind": "diameter",
  "nominal": 10.0,
  "upper": 0.02,
  "lower": -0.01
}
```

`basic` and `reference` are omitted when false. `preModifier` is present only
when non-empty.

### `threadCallout`

```json
{
  "id": "th-1",
  "entityId": "#18891",
  "designation": "M12x1.75",
  "threadType": "metric",
  "nominalDiameter": 12.0,
  "pitch": 1.75,
  "internal": true
}
```

A `threadCallout` exists only when the STEP file has an authored thread
designation. Cosmetic thread curves alone are not a callout.

### PMI edges

| Group | Source → target | Fields |
|---|---|---|
| `appliesTo` | toleranceValue / dimension → face / edge / threadCallout / threadFeature / `#stepId` | `resolution`, `resolutionReason`, `candidateRuntimeIds?`, `proxy?`, `mappedFrom?` |
| `datumOf` | datum → face / edge / `#stepId` | `resolution`, `resolutionReason`, `candidateRuntimeIds?` |
| `usesDRF` | toleranceValue / dimension → datumReferenceFrame | — |
| `drfReferences` | datumReferenceFrame → datum / commonDatum | `precedence`, `modifier`, `constrainsDOF` |

`targetKind` is not emitted. It is inferred from the target ID:
`BRepFace-*` → face, `BRepEdge-*` → edge, `#...` → step, thread and feature
prefixes → their respective kinds.

`appliesTo` and `datumOf` repeat the resolution outcome from
`pmiTopologyReferences.ts` verbatim. Unresolved targets stay as STEP entity IDs
and are never guessed.

### Resolution

| `resolution` | Meaning | `targetId` |
|---|---|---|
| `resolved` | unique runtime match | `BRepFace-*` / `BRepEdge-*` / thread target |
| `missing` | no runtime match | `#stepId` |
| `ambiguous` | multiple candidates | `#stepId` plus `candidateRuntimeIds` |

`resolutionReason` values:

```text
unique-stable-signature
target-not-mapped
stable-signature-unavailable
stable-signature-not-found
multiple-runtime-candidates
duplicate-stable-signature
step-identity-conflict
thread-curve-to-coaxial-cylinder
thread-curve-to-cylinder-face
```

A thread target inferred from presentation geometry carries `proxy: true` and
`mappedFrom: "GEOMETRIC_CURVE_SET"` (or the finer reason above). A proxy is a
documented interpretation, not an authored STEP fact.

## Derived layer

### Nodes

| Group | `derivedFrom` | Fields |
|---|---|---|
| `feature` | `geometry` | `provenance`, `axis`, `center`, `diameters`, `depth`, `coverage` |
| `threadFeature` | `geometry+pmi` | `provenance`, `proxy`, `sourceEntityIds`, `axis`, `nominalDiameter`, `pitch`, `featureId` |
| `toleranceZone` | `pmi` or `geometry+pmi` | `shape`, `size`, `projectedHeight`, `relatedToDRF`, `modifiers` |
| `commonDatum` | `pmi` | `label`, `members` |

`memberFaces` is not emitted; membership is represented by `memberFace` edges.

```json
{
  "feature": [{
    "id": "feat-4",
    "derivedFrom": "geometry",
    "provenance": "geometry",
    "axis": { "x": 0, "y": 0, "z": 1 },
    "center": { "x": 10, "y": 20, "z": 0 },
    "diameters": [5.0, 8.0],
    "depth": 4.0,
    "coverage": 0.97
  }],
  "toleranceZone": [{
    "id": "tz-21",
    "derivedFrom": "pmi",
    "shape": "cylindrical",
    "size": 0.5,
    "projectedHeight": 12.0,
    "relatedToDRF": true
  }]
}
```

### Edges

| Group | Source → target |
|---|---|
| `defines` | toleranceValue / dimension → toleranceZone |
| `memberFace` | feature / threadFeature → face |
| `threadRealizedBy` | threadCallout → threadFeature |

Thread chain:

```text
toleranceValue --appliesTo--> threadFeature
threadCallout  --threadRealizedBy--> threadFeature
threadFeature  --memberFace--> face(s)
```

A thread tolerance is never forced onto an arbitrary single face. If the thread
is represented by presentation curves, the target is a `threadFeature` with
`proxy: true`; if the thread is a semantic feature, the target may be a
`threadCallout`. The original `#stepId` is preserved in `sourceEntityIds`.

## Thread model

| STEP representation | Graph representation | Layer |
|---|---|---|
| semantic thread callout / designation | `threadCallout` | `pmi` |
| actual helical B-Rep | `face` | `geometry` |
| thread feature recognized from cylindrical faces | `threadFeature` | `derived` |
| cosmetic thread curves (`GEOMETRIC_CURVE_SET`) | `threadFeature` with `proxy: true` | `derived` |

A thread is not geometry unless the file contains actual helical B-Rep. In the
NIST fixtures, the usual case is a cosmetic curve set.

## Serialization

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
  "nodes": { },
  "edges": { }
}
```

Each exported part also gets a human-readable summary file next to the graph.
The graph itself contains no timestamp and no whitespace-indented formatting by
default. Use the summary for human inspection.

## Determinism

1. Fixed 6-significant-digit precision for emitted scalars.
2. Node groups sorted by group name; records sorted by `id`.
3. Edge groups sorted by group name; records sorted by
   `(sourceId, targetId, precedence)`.
4. `id` and `stepped` are the readable identity keys.
5. No timestamp. `stableHash` is FNV-1a over sorted node/edge identities.
6. Same STEP file in → byte-identical JSON out.

## Minimum graph

The minimum graph is face-level geometry, face adjacency, PMI, and derived
semantics. Conditional B-Rep groups are optional topology detail and are not
part of the minimum deliverable.

## Known gaps

- Material, surface finish, and cost basis are not in STEP.
- Exact B-spline/NURBS surface parameters are not emitted; only `surfaceType`
  and, when available, an analytic primitive.
- B-spline/NURBS curves are represented only by `curveType` on
  `topologyEdge`.
- Thread proxy mapping is a deterministic interpretation, not authored STEP
  semantics.
- Composite/multi-segment FCFs still flatten to one zone.
- PMI presentation geometry is excluded.
- `nist_stc_07_asme1_ap242-e3` and `nist_ftc_08_asme1_ap242-e1-tg` cannot be
  meshed by the occt-import-js 0.0.23 importer.

## Negative control

The cube fixture remains the geometry-only control:

- 6 faces, 12 B-Rep edges, 12 convex adjacencies with ~90° dihedral;
- zero PMI and zero derived nodes;
- byte-identical double export.

The AP203 fixture is the PMI-free negative control.

## Out of scope

The following belong to a separate reconstruction package:

- exact boundary curves and loop orientation;
- shell/solid grouping beyond the conditional groups;
- mesh fallback and tessellation geometry;
- 3D reconstruction and watertightness checks;
- `stableId` persistence metadata.
