#!/usr/bin/env node
/**
 * step-to-graph CLI — converts a STEP file into the versioned JSON graph.
 *
 * Usage:
 *   step-to-graph <input.stp> [-o out.json] [options]
 *
 * Options:
 *   -o, --out <path>            output .graph.json path (default: <input>.graph.json)
 *   -d, --deflection <mm>       linear tessellation deflection (default 0.1)
 *       --angular-deflection    angular tessellation deflection (default 0.1)
 *       --schema <AP203|AP242>  part schema override (auto-detects PMI otherwise)
 *       --brep-topology         include solid/shell/loop/topologyEdge/vertex groups
 *       --no-verify             skip the byte-identical double-run determinism check
 *   -h, --help                  show this help
 */
import fs from "node:fs";
import path from "node:path";
import { stepToGraph } from "./stepToGraph";
import { loadLocalOcct } from "./occtNode";

interface CliArgs {
  input: string | undefined;
  out: string | undefined;
  linearDeflection: number;
  angularDeflection: number;
  schema: string | undefined;
  brepTopology: boolean;
  verify: boolean;
  help: boolean;
}

const printHelp = () => {
  console.log(`step-to-graph
  STEP (AP203/AP214/AP242) → versioned JSON graph (graphVersion 2).

Usage:
  step-to-graph <input.stp> [-o out.json] [options]

Options:
  -o, --out <path>           output .graph.json path (default: <input>.graph.json)
  -d, --deflection <mm>      linear tessellation deflection (default 0.1)
      --angular-deflection   angular tessellation deflection (default 0.1)
      --schema <AP203|AP242> part schema override (auto-detects PMI otherwise)
      --brep-topology        include solid/shell/loop/topologyEdge/vertex groups
      --no-verify            skip the byte-identical double-run determinism check
  -h, --help                 show this help
`);
};

const parseArgs = (argv: string[]): CliArgs => {
  const args: CliArgs = {
    input: undefined,
    out: undefined,
    linearDeflection: 0.1,
    angularDeflection: 0.1,
    schema: undefined,
    brepTopology: false,
    verify: true,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "-h":
      case "--help":
        args.help = true;
        break;
      case "-o":
      case "--out":
        args.out = argv[++i];
        break;
      case "-d":
      case "--deflection":
        args.linearDeflection = Number(argv[++i]);
        break;
      case "--angular-deflection":
        args.angularDeflection = Number(argv[++i]);
        break;
      case "--schema":
        args.schema = argv[++i];
        break;
      case "--brep-topology":
        args.brepTopology = true;
        break;
      case "--no-verify":
        args.verify = false;
        break;
      default:
        if (arg.startsWith("-")) {
          throw new Error(`Unknown option: ${arg}\nRun with --help for usage.`);
        }
        if (!args.input) {
          args.input = arg;
        } else {
          throw new Error(`Unexpected extra argument: ${arg}\nRun with --help for usage.`);
        }
    }
  }
  return args;
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.input) {
    printHelp();
    process.exitCode = args.help ? 0 : 1;
    return;
  }

  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`STEP file not found: ${inputPath}`);
  }

  // Preload the OCCT instance once (heavy wasm allocation) so the
  // determinism double-run reuses it.
  const occt = await loadLocalOcct();
  const exportGraphOnce = async () =>
    stepToGraph(inputPath, {
      schema: args.schema,
      linearDeflection: args.linearDeflection,
      angularDeflection: args.angularDeflection,
      occtInstance: occt,
      includeBrepTopology: args.brepTopology,
    });

  const graph = await exportGraphOnce();
  let source = graph.source.topologySource;
  if (args.verify) {
    const again = await exportGraphOnce();
    if (JSON.stringify(graph) !== JSON.stringify(again)) {
      throw new Error(`Graph export is not byte-identical across runs (${inputPath})`);
    }
  }

  const outPath = args.out
    ? path.resolve(args.out)
    : inputPath.replace(/(\.stp|\.step)$/i, "") + ".graph.json";
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(graph), "utf-8");

  console.log(`Wrote ${outPath}`);
  console.log(
    `  ${graph.source.fileName}: ${graph.source.schema} [${graph.source.topologySource}] `
    + `nodes=${graph.source.nodeCount} edges=${graph.source.edgeCount} `
    + `stableHash=${graph.source.stableHash}`
  );
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});