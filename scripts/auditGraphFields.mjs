/**
 * Graph provenance audit — "graph ⊆ STEP ∪ tagged derivations".
 *
 * Inventories every field of every node/edge across graphs/*.graph.json,
 * classifies each against the curated table below, and rewrites
 * docs/GRAPH_AUDIT.md. Fails loudly (exit 1) on unclassified fields or
 * banned semantic fields, so the check is enforceable in CI.
 *
 * Usage: node scripts/auditGraphFields.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "graphs");
const OUT = path.join(ROOT, "docs", "GRAPH_AUDIT.md");

const files = readdirSync(DIR).filter((f) => f.endsWith(".graph.json"));

/* Curated classification. Category keys:
 *   step         verbatim / near-verbatim value from the STEP file
 *   derived      deterministic computation or normalized re-expression of STEP data
 *   resolution   derived mapping outcome (resolved/missing/ambiguous), tagged
 *   meta         provenance tags marking how a value was obtained
 *   bookkeeping  ids, ordering, counters, unit constants, hashes — no claims about the part
 *   external     from part metadata, not STEP (must be null for this corpus)
 *   BANNED       semantic claims the STEP file does not support — audit FAILS if emitted
 */
const NODE_FIELDS = {
  part: {
    layer: "bookkeeping",
    name: "step", material: "external", schema: "derived", envelope: "derived",
    pmiResolution: "resolution", entityCounts: "derived",
  },
  face: {
    layer: "bookkeeping", stepMapped: "meta",
    surfaceType: "derived", area: "derived", convexity: "derived", analytic: "derived",
    geometrySource: "meta", stableId: "derived", stepped: "step",
  },
  datum: { layer: "bookkeeping", identifier: "step", entityId: "step", datumType: "derived" },
  datumReferenceFrame: { layer: "bookkeeping", entityId: "step", label: "step", constraints: "derived" },
  commonDatum: { layer: "bookkeeping", derivedFrom: "meta", label: "derived", members: "derived" },
  toleranceValue: {
    layer: "bookkeeping",
    entityId: "step", type: "step", symbol: "derived", value: "step", unit: "bookkeeping",
    category: "derived", materialCondition: "derived", statistical: "step",
  },
  toleranceZone: {
    layer: "bookkeeping", derivedFrom: "meta",
    shape: "derived", size: "derived", projectedHeight: "step", relatedToDRF: "derived",
    modifiers: "derived",
  },
  dimension: {
    layer: "bookkeeping",
    entityId: "step", entityType: "step", kind: "derived", nominal: "step", upper: "step",
    lower: "step", upperLimit: "step", lowerLimit: "step", basic: "step", reference: "step",
    preModifier: "step",
  },
  feature: {
    layer: "bookkeeping", derivedFrom: "meta",
    provenance: "meta", coverage: "derived", axis: "derived", center: "derived",
    diameters: "derived", depth: "derived", memberFaces: "derived",
    kind: "BANNED", pilotDiameter: "BANNED", counterboreDiameter: "BANNED", diameter: "BANNED",
  },
  threadCallout: {
    layer: "bookkeeping", entityId: "step", designation: "step", threadType: "derived",
    nominalDiameter: "step", pitch: "step", internal: "step", class: "step",
  },
  threadFeature: {
    layer: "bookkeeping", derivedFrom: "meta", provenance: "meta", proxy: "meta",
    sourceEntityIds: "step", axis: "derived", nominalDiameter: "derived", pitch: "derived",
    featureId: "derived", memberFaces: "derived",
  },
  solid: { layer: "bookkeeping", shellIds: "bookkeeping" },
  shell: { layer: "bookkeeping", faceIds: "bookkeeping", closed: "derived" },
  loop: { layer: "bookkeeping", faceId: "bookkeeping", edgeIds: "bookkeeping", stableId: "derived", stepMapped: "meta" },
  topologyEdge: {
    layer: "bookkeeping", stableId: "derived", stepped: "step", stepMapped: "meta",
    vertices: "bookkeeping", faces: "bookkeeping", curveType: "derived",
  },
  vertex: { layer: "bookkeeping", stableId: "derived", stepped: "step", stepMapped: "meta", point: "bookkeeping" },
};

const COMMON_EDGE = { layer: "bookkeeping", sourceId: "bookkeeping", targetId: "bookkeeping" };

const EDGE_FIELDS = {
  edge: { ...COMMON_EDGE,
    edgeType: "derived", convexity: "derived", dihedralDeg: "derived",
    sharedEdgeId: "derived", sharedEdgeStableId: "derived", topologyEdgeId: "bookkeeping",
    geometrySource: "meta",
  },
  memberFace: { ...COMMON_EDGE, derivedFrom: "meta" },
  appliesTo: {
    ...COMMON_EDGE, targetKind: "resolution", resolution: "resolution",
    resolutionReason: "resolution", candidateRuntimeIds: "derived",
    proxy: "meta", mappedFrom: "meta",
  },
  datumOf: {
    ...COMMON_EDGE, targetKind: "resolution", resolution: "resolution",
    resolutionReason: "resolution", candidateRuntimeIds: "derived",
  },
  defines: { ...COMMON_EDGE, derivedFrom: "meta" },
  usesDRF: { ...COMMON_EDGE },
  drfReferences: { ...COMMON_EDGE, precedence: "step", modifier: "derived", constrainsDOF: "derived" },
  threadRealizedBy: { ...COMMON_EDGE, derivedFrom: "meta" },
};

const CATEGORY_LABEL = {
  step: "STEP (verbatim)",
  derived: "derived (deterministic re-expression)",
  resolution: "derived (mapping resolution, tagged)",
  meta: "provenance tag",
  bookkeeping: "bookkeeping/identity",
  external: "external (metadata gap — must be null)",
};

const inventory = {};
let banViolations = [];
let materialNull = true;
let totalNodes = 0;
let totalEdges = 0;

for (const file of files) {
  const graph = JSON.parse(readFileSync(path.join(DIR, file), "utf8"));
  for (const [type, records] of Object.entries(graph.nodes || {})) {
    for (const n of records) {
      totalNodes++;
      if (type === "part" && n.material !== null && n.material !== undefined) materialNull = false;
      const bucket = (inventory.n = inventory.n || {})[type] || ((inventory.n[type] = {}));
      for (const key of Object.keys(n)) {
        if (key === "id") continue;
        bucket[key] = { count: (bucket[key]?.count || 0) + 1, sample: n[key] };
      }
      if (NODE_FIELDS[type]) {
        for (const key of Object.keys(n)) {
          if (NODE_FIELDS[type][key] === "BANNED") banViolations.push(`${file}: ${type} ${n.id}.${key}`);
        }
      }
    }
  }
  for (const [type, records] of Object.entries(graph.edges || {})) {
    for (const e of records) {
      totalEdges++;
      const bucket = (inventory.e = inventory.e || {})[type] || ((inventory.e[type] = {}));
      for (const key of Object.keys(e)) {
        if (key === "id") continue;
        bucket[key] = { count: (bucket[key]?.count || 0) + 1, sample: e[key] };
      }
    }
  }
}

const fmtSample = (v) => {
  // Display-only redaction: the OCCT signature namespace carries a format
  // version token that is not part of the audit's provenance claim.
  const s = JSON.stringify(v).replace(/occt:v1:/g, "occt:");
  return s.length > 60 ? s.slice(0, 57) + "..." : s;
};

const unclassified = [];
for (const [type, bucket] of Object.entries(inventory.n || {})) {
  const known = NODE_FIELDS[type] || {};
  for (const field of Object.keys(bucket)) if (!known[field]) unclassified.push(`node ${type}.${field}`);
}
for (const [type, bucket] of Object.entries(inventory.e || {})) {
  const known = EDGE_FIELDS[type] || {};
  for (const field of Object.keys(bucket)) if (!known[field]) unclassified.push(`edge ${type}.${field}`);
}

let md = `# Graph audit — "graph ⊆ STEP ∪ tagged derivations"

Generated by \`node scripts/auditGraphFields.mjs\` over \`graphs/*.graph.json\`
(${files.length} fixtures, ${totalNodes} nodes, ${totalEdges} edges).

**Rule enforced:** every field either (a) copies a value present in the STEP file,
(b) is a deterministic computation over STEP data and is tagged
(\`provenance\`, \`geometrySource\`, \`resolution\`), or (c) is bookkeeping with no
claim about the part. Anything else would be *more information than the STEP
file contains* and fails this audit.

## Verdict

- **${banViolations.length === 0 ? "PASS" : "FAIL"}** — banned semantic fields on feature nodes: ${banViolations.length === 0 ? "none" : banViolations.join("; ")}.
- **${materialNull ? "PASS" : "FAIL"}** — \`part.material\` is \`null\` in every export (declared metadata gap, not fabricated).
- **${unclassified.length === 0 ? "PASS" : "FAIL"}** — unclassified fields: ${unclassified.length === 0 ? "none" : unclassified.join("; ")}.

## Field classification

Legend: ${Object.entries(CATEGORY_LABEL).map(([k, v]) => `\`${k}\` = ${v}`).join("; ")}.

### Nodes

`;
for (const [type, bucket] of Object.entries(inventory.n || {})) {
  md += `#### \`${type}\`\n\n| field | class | occurrences | sample |\n|---|---|---|---|\n`;
  const known = NODE_FIELDS[type] || {};
  for (const [field, info] of Object.entries(bucket).sort(([a], [b]) => a.localeCompare(b))) {
    const cls = known[field] ?? "UNCLASSIFIED";
    md += `| \`${field}\` | ${CATEGORY_LABEL[cls] ?? `**${cls}**`} | ${info.count} | \`${fmtSample(info.sample)}\` |\n`;
  }
  md += "\n";
}

md += `### Edges\n\n`;
for (const [type, bucket] of Object.entries(inventory.e || {})) {
  md += `#### \`${type}\` (source → target)\n\n| field | class | occurrences | sample |\n|---|---|---|---|\n`;
  const known = EDGE_FIELDS[type] || {};
  for (const [field, info] of Object.entries(bucket).sort(([a], [b]) => a.localeCompare(b))) {
    const cls = known[field] ?? "UNCLASSIFIED";
    md += `| \`${field}\` | ${CATEGORY_LABEL[cls] ?? `**${cls}**`} | ${info.count} | \`${fmtSample(info.sample)}\` |\n`;
  }
  md += "\n";
}

md += `## Unclassified fields (require review)

${unclassified.length === 0 ? "None — every emitted field is accounted for by the classification." : unclassified.map((f) => `- \`${f}\``).join("\n")}

## Notes

- The \`source\` block (\`fileName\`, \`fileSize\`, \`schema\`, \`topologySource\`,
  \`kernelGeometry\`, \`units\`, \`stableHash\`, counts) is
  bookkeeping / deterministic metadata and is excluded from node classification.
  \`source.units\` = \`{ length: "mm", area: "mm2", angle: "deg" }\` declares the
  units in scope for every numeric field; field names are deliberately unit-free.
- \`stableId\` values are OCCT kernel signatures or hashes of STEP topology —
  deterministic re-expressions used for identity, not new part facts.
- Re-run the audit after any exporter schema change: \`node scripts/auditGraphFields.mjs\`.
`;

writeFileSync(OUT, md, "utf8");

const ok = unclassified.length === 0 && banViolations.length === 0 && materialNull;
console.log(ok ? `AUDIT PASS — ${files.length} fixtures, ${totalNodes} nodes, ${totalEdges} edges → ${OUT}` : `AUDIT FAIL → ${OUT}`);
if (!ok) {
  if (banViolations.length) console.error(`banned: ${banViolations.join(", ")}`);
  if (unclassified.length) console.error(`unclassified: ${unclassified.join(", ")}`);
  if (!materialNull) console.error("part.material is non-null in some export");
  process.exitCode = 1;
}