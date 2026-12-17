/**
 * End-to-end verification of the package on the cube fixture (negative
 * control: no PMI, pure geometry). Asserts determinism + cube invariants.
 *
 * Usage: npm test   (or)   npx tsx scripts/verifyExport.ts [fixture.stp]
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { stepToGraph } from "../src/index";

const require = createRequire(import.meta.url);

const fixturePath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(
      path.dirname(require.resolve("occt-import-js/package.json")),
      "test", "testfiles", "simple-basic-cube", "cube.stp"
    );
if (!fs.existsSync(fixturePath)) {
  throw new Error(`Missing STEP fixture: ${fixturePath}`);
}

const baseName = path.basename(fixturePath).replace(/\.stp$/i, "");
const graph = await stepToGraph(fixturePath, { schema: "AP203" });
const graphAgain = await stepToGraph(fixturePath, { schema: "AP203" });
assert.equal(
  JSON.stringify(graph),
  JSON.stringify(graphAgain),
  "graph export must be byte-identical across runs"
);

// Base substrate
assert.equal(graph.graphVersion, 2);
assert.equal(graph.source.schema, "AP203");
assert.equal(graph.nodes.part?.length || 0, 1);
assert.equal(graph.nodes.face?.length || 0, 6);
assert.equal(graph.edges.edge?.length || 0, 12);

// Grouped records do not repeat the group type.
for (const [type, records] of Object.entries(graph.nodes)) {
  for (const record of records) {
    assert.equal("nodeType" in record, false, `${type} record repeats nodeType`);
    assert.equal("layer" in record, false, `${type} record repeats layer`);
  }
}
for (const [type, records] of Object.entries(graph.edges)) {
  for (const record of records) {
    assert.equal("nodeType" in record, false, `${type} record repeats nodeType`);
    assert.equal("layer" in record, false, `${type} record repeats layer`);
  }
}

// Every cube edge is convex with ~90° dihedral.
for (const edge of graph.edges.edge || []) {
  assert.equal(edge.convexity, "convex", `cube edge ${edge.id} should be convex`);
  assert.ok(
    Math.abs(Number(edge.dihedralDeg) - 90) < 1e-3,
    `dihedral ~90 got ${edge.dihedralDeg}`
  );
}

// Negative control: no PMI on the geometry-only cube.
for (const nodeType of ["datum", "datumReferenceFrame", "toleranceValue", "toleranceZone", "dimension", "feature"]) {
  assert.equal(
    graph.nodes[nodeType]?.length || 0,
    0,
    `cube should have no ${nodeType} nodes`
  );
}

console.log(
  `Verified ${baseName}: ${graph.source.nodeCount} nodes / ${graph.source.edgeCount} edges, ` +
  `12 convex cube adjacencies, no PMI, deterministic [${graph.source.topologySource}].`
);