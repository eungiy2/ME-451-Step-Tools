<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/d737b9fc-1d98-4369-8c60-e74820466b14

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Graph export (STEP → JSON graph)

The exporter turns a loaded STEP part into a JSON graph
(one `<part>.graph.json` per fixture in `graphs/`). Design and usage:

- `docs/EXPORT_GRAPH_PLAN.md` — design rationale; implements Task 2 of
  `docs/STUDENT_PLAN.md` per `docs/PROJECT_ARCHITECTURE_AND_ROADMAP.md`.
- `docs/GRAPH_SPEC.md` — the node/edge schema, geometry / PMI / derived layers,
  determinism, known gaps, negative control.
- `docs/GRAPH_AUDIT.md` + `scripts/auditGraphFields.mjs` — provenance audit
  ("the graph never carries more information than the STEP file supports").

Scripts: `npm run export:graphs` (bulk export + determinism check),
`npm run verify:graph` (cube end-to-end + negative control),
`npm run verify:graph:kernel` (kernel geometry attributes),
`node scripts/auditGraphFields.mjs` (provenance audit → rewrites
`docs/GRAPH_AUDIT.md`).
