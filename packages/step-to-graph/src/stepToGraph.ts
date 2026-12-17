/**
 * High-level one-call pipeline: STEP file (bytes or path) → graph JSON.
 *
 * This mirrors the pipeline used by the CLI:
 *   parseStepFile → parseStepWithOcct (local wasm) → autoGenerateFaceMapping
 *   → enrichPmiTopologyReferences → exportGraph
 */
import fs from "node:fs";
import path from "node:path";
import { parseStepFile } from "./stepParser";
import { parseStepWithOcct } from "./stepOcctParser";
import { autoGenerateFaceMapping } from "./geometryClassifier";
import { enrichPmiTopologyReferences } from "./pmiTopologyReferences";
import { exportGraph, type ExportGraphResult } from "./graphExporter";
import { loadLocalOcct } from "./occtNode";

export interface StepToGraphOptions {
  /** Display name used in the graph `source.fileName`. Defaults to basename. */
  fileName?: string;
  /** Part schema override (AP203 / AP214 / AP242). Auto-detects PMI otherwise. */
  schema?: string;
  /** Linear tessellation deflection in mm (default 0.1). */
  linearDeflection?: number;
  /** Angular tessellation deflection in degrees (default 0.1). */
  angularDeflection?: number;
  /** Pre-built OCCT instance (defaults to the local wasm wrapper). */
  occtInstance?: any;
  /** Opt in to conditional B-Rep detail (solid/shell/loop/topologyEdge/vertex).
   *  The default graph stays face-level. */
  includeBrepTopology?: boolean;
}

export type StepInput = Uint8Array | ArrayBuffer | string;

const toBytes = async (input: StepInput): Promise<{ bytes: Uint8Array; resolvedName: string }> => {
  if (typeof input === "string") {
    const resolved = path.resolve(input);
    return {
      bytes: new Uint8Array(fs.readFileSync(resolved)),
      resolvedName: path.basename(resolved),
    };
  }
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return { bytes, resolvedName: "part.stp" };
};

/**
 * Convert a STEP file into the versioned JSON graph.
 *
 * @example
 * const graph = await stepToGraph("fixture.stp", { schema: "AP242" });
 * fs.writeFileSync("fixture.graph.json", JSON.stringify(graph, null, 2));
 */
export async function stepToGraph(
  input: StepInput,
  options: StepToGraphOptions = {}
): Promise<ExportGraphResult> {
  const { bytes, resolvedName } = await toBytes(input);
  const fileName = options.fileName || resolvedName;
  const text = new TextDecoder("utf-8").decode(bytes);

  const parsedBase = parseStepFile(fileName, text);
  const occt = options.occtInstance || await loadLocalOcct();
  const occtResult = await parseStepWithOcct(bytes, {
    linearDeflection: options.linearDeflection ?? 0.1,
    angularDeflection: options.angularDeflection ?? 0.1,
    occtInstance: occt,
  });
  if (!occtResult?.success) {
    throw new Error(occtResult?.error || "OCCT parse returned no success result");
  }
  if (!occtResult.meshes?.length) {
    throw new Error("OCCT parse returned no meshes");
  }

  const faceMapping = autoGenerateFaceMapping(occtResult.meshes, text);
  const parsed = enrichPmiTopologyReferences(parsedBase, occtResult, faceMapping);

  return exportGraph({
    parsed,
    occtResult,
    faceMapping,
    partMetadata: options.schema ? { schema: options.schema } : undefined,
    includeBrepTopology: options.includeBrepTopology,
  });
}