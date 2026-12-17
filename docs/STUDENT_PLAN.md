# STUDENT PLAN — LLM Interaction with Graph Representations of Solid Models + PMI

Course: ME 497 / ME 451 mini-project, **Topic 3: Training a Manufacturing Software
Agent to Correlate Design Intent with Tolerances** (Fall 2026)

- **Team size:** four students (per course rules for 4-credit-hour enrollment).
- **Final deliverable:** an eight-page technical paper in NAMRC format
  (skeleton: `namrc54-abstract.tex` in repo root; template in `asmeconf/`).
- **Budget:** $100 for physical example parts used in classroom demonstrations.
- **Course policy on AI:** see the *AI Use Clause* section at the bottom of
  this document — read it before writing any part of the paper.

---

## Learning objectives

By the end of the project a student will be able to:

1. Read AP242 STEP files and explain how B-Rep topology and PMI (datums, DRFs,
   dimensions, geometric tolerances) are encoded in them.
2. Interpret GD&T callouts per ASME Y14.5 and connect them to part geometry.
3. Design a graph representation of a solid model that carries both geometric
   (topology, convexity/concavity) and semantic (PMI, features) information.
4. Design and execute controlled experiments testing whether LLM agents can
   parse, reason about, and act on that graph representation.
5. Build a gold-standard dataset pairing parts with feature/tolerance/
   manufacturing-operation descriptors, suitable for training a DL pipeline.

---

## Task 1 — Read the materials, use an LLM to learn the code and standards

**Goal:** Build enough understanding of the code, the standards, and the sample
files to modify the program confidently in Task 2 — *using an LLM agent as a
learning tool, and documenting what it does and does not help with.*

### Steps

1. **Environment setup.** Install Node.js; `npm install` inside
   `Project Materials/STEP Tools/`; run `npm run dev`; load sample files from
   `STEP samples with PMI/AP242/` and inspect faces, edges, datums, and FCFs
   in the viewer.
2. **Read, in this order:**
   - `Project Materials/STEP Tools/README.md` and `CLINE.md`
   - `Project Materials/STEP Tools/docs/PROJECT_ARCHITECTURE_AND_ROADMAP.md`
   - `docs/OCCT_NATIVE_TOPOLOGY_PLAN.md`
   - ASME Y14.5 (library copy) — focus on: datum features, datum reference
     frames, dimensional tolerances, and the 14 geometric characteristic
     symbols, especially position, profile, orientation, and form controls.
3. **Open one STEP file by hand** (e.g. `nist_ctc_01_asme1_ap242-e1.stp` in a
   text editor). Find: `ADVANCED_FACE` entities, `CYLINDRICAL_SURFACE`,
   dimensional tolerance entities, datum feature symbols, and geometric
   tolerance entities. Map at least three PMI callouts from raw STEP entities
   to what the viewer displays.
4. **LLM-assisted code comprehension.** Using opencode with GLM 5.3-flash
   (Lumen, see `opencode.json`; ask Prof. Correa about `LUMEN_API_KEY`):
   - Ask the agent to explain the data flow
     `stepParser.ts → pmiTopologyReferences.ts → stepOcctParser.ts → viewer`.
   - Ask it to trace how one specific tolerance (e.g. the position FCF in
     `nist_ctc_02`) reaches the screen.
   - Record every question you ask, the answer, and whether you verified it
     against the code. *Unverified LLM explanations do not count as
     understanding.*

### Deliverable 1 (internal checkpoint — feeds the course abstract, due 9/17)

- A 3–5 page report: architecture diagram of the program, a walkthrough of one
  PMI callout from STEP file to screen, a 1-page ASME Y14.5 summary, and an
  appendix of your LLM Q&A log with your verification notes.

---

## Task 2 — Encode STEP + PMI as a graph (the core design task)

**Goal:** Extend the program with an exporter that emits the loaded part as a
graph `G = (V, E)` in JSON, where **node and edge attribute design is the
deliverable** — treat it as a research design problem, not a dump of everything.

### Requirements

- **Minimum geometric information** (explicitly required):
  - Face-adjacency graph: node per face, edge per shared topological edge.
  - **Convexity/concavity** of each face-to-face adjacency (the dihedral sign
    at the shared edge), plus the dihedral angle.
  - Surface type per node (plane, cylinder, cone, sphere, torus, B-spline).
  - Edge type where relevant (line, circle, ellipse).
- **PMI information** (attach, don't merge):
  - Nodes for PMI records (datums, dimensions, geometric tolerances/FCFs)
    with typed attributes (tolerance value, zone shape, modifiers such as
    ⌀ / MMC / LMC, datum references).
  - Edges linking each PMI node to the exact faces/edges it applies to —
    reuse `pmiTopologyReferences.ts` resolution; do not invent a second
    mapping route.
  - Preserve unresolved/ambiguous associations as explicit attributes —
    never silently drop or guess them.
- **Serialization:** versioned JSON (e.g. `{ "graphVersion": 2, "source":
  {...}, "nodes": [...], "edges": [...] }`), one file per loaded part, plus a
  human-readable summary. Keep it deterministic: same STEP file in, byte-identical
  graph out. Do not store a timestamp in the graph.

### Design questions to answer in your report (and defend)

- Node-per-face vs. node-per-feature: which goes in the base graph and which
  is derived? (The codebase roadmap already plans a feature-recognition layer
  — Task 2 builds the substrate it would consume.)
- How do you represent tolerance *zones* vs. tolerance *values*?
- How do you represent a datum reference frame (ordered datum list) without
  turning the graph into a tree?
- What convexity/concavity computation do you use for cylindrical and
  partial-cylindrical faces (hint: the viewer code already fits cylinders)?
- What is the minimum graph that still lets an LLM answer manufacturing
  questions? Bigger is not better — every extra attribute is context-window
  cost in Task 3.

### Deliverable 2 (internal checkpoint — feeds the first paper draft, due 10/22)

- `exportGraph` capability in the app (or a script over the same modules) +
  graphs for all NIST AP242 fixtures, a graph **specification document**
  (node/edge schema with rationale and an example snippet per entity type),
  and lint/build passing. Include one AP203 file as a negative control
  (geometry only, no PMI).

---