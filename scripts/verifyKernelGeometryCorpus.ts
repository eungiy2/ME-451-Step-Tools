/**
 * Verify every exported graph reports `source.kernelGeometry: true`.
 *
 * `kernelGeometry: true` means every adjacency edge on the run was classified
 * by the OCCT kernel (exact normals/dihedral) with no TypeScript tessellation
 * fallback. Run after re-exporting with a rebuilt native wrapper to prove the
 * "all topologies inferred by OCCT kernel" goal mechanically.
 *
 * Usage: npx tsx scripts/verifyKernelGeometryCorpus.ts [graphsDir]
 * Defaults to ./graphs. Exits nonzero when any graph is mixed (kernel + TS).
 */
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2] || "graphs");
if (!fs.existsSync(dir)) {
  console.error(`Missing graphs directory: ${dir}`);
  process.exit(1);
}
const files = fs.readdirSync(dir).filter((name) => name.endsWith(".graph.json")).sort();

const rows: { name: string; kernel: boolean }[] = [];
for (const file of files) {
  const graph = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  rows.push({ name: file.replace(/\.graph\.json$/, ""), kernel: graph?.source?.kernelGeometry === true });
}
rows.sort((a, b) => Number(a.kernel) - Number(b.kernel));
for (const row of rows) {
  console.log(`  ${row.kernel ? "OK  " : "MIXED"} ${row.name}  kernelGeometry=${row.kernel}`);
}

const kernelCount = rows.filter((r) => r.kernel).length;
const ok = kernelCount === rows.length;
console.log(
  `\n${ok
    ? `PASS — all ${rows.length} graphs are fully OCCT-kernel-derived`
    : `FAIL — only ${kernelCount}/${rows.length} graphs are kernel-derived; the rest contain TypeScript fallback geometry. Fix the wrapper contacts (see native/occt-topology-wrapper) and re-export.`}`
);
process.exitCode = ok ? 0 : 1;