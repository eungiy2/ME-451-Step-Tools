/**
 * step-to-graph — public API.
 *
 * STEP file → versioned JSON graph (faces, features, PMI, topology
 * references). See docs/GRAPH_SPEC.md (graphVersion 2) for the output schema.
 */

/* High-level one-call pipeline */
export { stepToGraph } from "./stepToGraph";
export type { StepToGraphOptions, StepInput } from "./stepToGraph";
export { loadLocalOcct } from "./occtNode";

/* STEP text parser (pure TS, no wasm) */
export { parseStepFile, generateSampleStepText } from "./stepParser";
export type {
  StepParseResult,
  ParsedStepPoint,
  ParsedStepCylinder,
  StepEntitySummary,
  ParsedStepTolerance,
  ParsedStepSurfaceGeometry,
  ParsedStepDatum,
  ParsedStepDatumTarget,
  ParsedStepDatumReference,
  ParsedStepFrameBasis,
  ParsedStepDatumReferenceFrame,
} from "./stepParser";

/* OCCT tessellation + native topology payloads */
export { parseStepWithOcct } from "./stepOcctParser";
export type { OcctTessellationParams } from "./stepOcctParser";
export {
  loadOcct,
  getConfiguredOcctLoadOptions,
  resolveOcctLoadOptions,
} from "./occtLoader";
export type { OcctTopologyMode, OcctLoadOptions } from "./occtLoader";
export {
  EMPTY_OCCT_TOPOLOGY_OFFSETS,
  hasNativeOcctTopology,
  normalizeOcctMeshTopology,
} from "./occtTopologyPayload";
export type {
  OcctTopologyPoint,
  OcctNativeVertexPayload,
  OcctNativeEdgePayload,
  OcctNativeFaceDescriptorPayload,
  OcctNativeLoopPayload,
  OcctNativeMeshPayload,
  OcctTopologyOffsets,
  NormalizedOcctVertex,
  NormalizedOcctEdge,
  NormalizedOcctLoop,
  NormalizedOcctFaceTopology,
  NormalizedOcctMeshTopology,
} from "./occtTopologyPayload";
export {
  extractStepTopology,
  attachStepTopologyToLines,
} from "./stepTopology";
export type {
  StepTopology,
  StepTopologyPoint,
  StepTopologyVertex,
  StepTopologyEdge,
  StepTopologyLoop,
  TessellatedEdgeLine,
} from "./stepTopology";

/* Face mapping + PMI topology resolution */
export { autoGenerateFaceMapping, classifyBRepFaces } from "./geometryClassifier";
export type { ClassifiedFace } from "./geometryClassifier";
export {
  enrichPmiTopologyReferences,
  createPmiTopologyResolver,
} from "./pmiTopologyReferences";
export type {
  PmiTopologyReference,
  PmiTopologyReferenceSummary,
  PmiTopologyResolver,
  PmiTopologyEntityKind,
  PmiTopologyResolution,
} from "./pmiTopologyReferences";

/* Graph serialization */
export {
  exportGraph,
  buildFaceNodes,
  buildEdgeRelations,
  buildFeatureNodes,
  buildPmiNodes,
  buildConditionalBrepNodes,
} from "./graphExporter";
export type {
  ExportGraphResult,
  GraphNode,
  GraphEdge,
  GraphExporterInput,
  GraphExporterTopology,
  FaceBuildOutput,
  HoleFeatureCandidate,
} from "./graphExporter";

/* Geometry math used by the exporter (also useful standalone) */
export {
  fitCylinder,
  computeVertexNormals,
  vec3AddScaled,
  vec3Cross,
  vec3Dot,
  vec3Length,
  vec3LengthSq,
  vec3Normalize,
  vec3Scale,
  vec3Sub,
  axisFoot,
} from "./cylinderFit";
export type { CylinderFit, Vec3 } from "./cylinderFit";
export {
  computeAreaWeightedNormal,
  computeFaceConvexity,
  computeAdjacencyDihedral,
  computeFacePairDihedral,
  outwardNormalAt,
  vertexCentroid,
  faceSize,
  edgeMidpoint,
} from "./convexity";
export type { ConvexityLabel, FaceDescriptor, DihedralResult } from "./convexity";