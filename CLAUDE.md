# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repository is

University project for **CC451 Interacción Humano Computador** (UNI, 2026-2): **SafeMine Hands-Free**, a voice-first PWA for reporting safety risks in mining and construction (Tema 18). All content is written in **Spanish**. Keep it that way.

The code is being built node by node following `documentation/grafo.md` (npm workspaces `shared/`, `backend/`, `frontend/`, layout in `documentation/desing/arquitectura.md` §9). Commands from the repo root: `npm install`, `npm run dev`, `npm run build`, `npm test` (Vitest, one project per workspace), `npm run lint`, `npm run format`. Run a single test file with `npx vitest run <path>`. If npm times out on this network, use `NODE_OPTIONS=--dns-result-order=ipv4first npm install --maxsockets=4`.

## Documentation map

| Path | Role |
| :--- | :--- |
| `documentation/entregables/labpc2.md` | Grading rubric for PC2 (analysis and medium-fidelity design). |
| `documentation/entregables/labpc3.md` | Grading rubric for **PC3, the current deliverable**: evidence of modules covering HU/RF (code links + screenshots), functional prototype (the team targets **80 %**, the rubric asks 70 %), mandatory capabilities demo, published code, 3-min-per-member video, code quality. Its stated deadline ("11 de nov") looks copied from another term; dates are tentative. |
| `documentation/entregables/informe-avance-pc3.md` | PC3 report template: 80 % scope (14/16 screens, 21/23 Must+Should HU), evidence table per HU, mandatory capabilities, screens, code quality, lessons 10–13 mapping, video plan. Cells marked ⬜ are filled as DAG nodes get a green flag. |
| `documentation/propuesta.md` | Only the part from **"Tema 18"** onward is ours. The "Marco común" above it is the professor's requirements for every project. The appended section holds the full **user stories (HU)**. |
| `documentation/requerimentos/casos-de-uso.md` | **Use cases (CU-01–CU-13)**: actors, use-case diagram, and a formal template per CU (preconditions, main and alternate flows, postconditions). |
| `documentation/entregables/informe-avance-pc2.md` | Main PC2 report: stakeholders, PACT, RF/RNF, traceability matrix, similar systems, usability criteria, 3 design alternatives, screen diagram and flow simulation, Gantt chart. |
| `documentation/desing/arquitectura.md` | Architecture proposal: modular monolith (React+Vite PWA and Node/Fastify/Socket.IO backend, served as one process), C4 diagrams L1–L3, `LlmProvider` abstraction, data model, REST and WebSocket contract. |
| `documentation/roadmap.md` | Action plan to finish the project: phases 1–6 aligned with the report's Gantt (§11), MVP increments (mobile first), each mapped to HU/RF/CU/screens, plus risks. Keep its dates in sync with the Gantt. |
| `documentation/grafo.md` | Task DAG derived from the roadmap for parallel agent orchestration: nodes (PC*, B*, BE*, FE*, OP*, EVF, PQ* for PC3, EV*, IT*, EN*; gates G1, G3 = 80 % PC3, G2 = MVP) with dependencies, owned files, green-flag criteria, execution waves, critical path, and a status table the orchestrator updates. Keep it in sync with `roadmap.md`. |
| `documentation/desing/guia-de-voz.md` | Conversational design (lessons 10–11): 8-stage VUI pipeline mapping, latency budget, hybrid rules+LLM control, RAG-lite protocols, assistant personality (OCEAN, equalization), risk-based confirmations, phrase catalog, ethics/Ley 29733. **Every assistant phrase must follow it.** |
| `documentation/evaluacion/plan-evaluacion.md` | Evaluation plan (lessons 12–13): formative (EVF, before PC3) and summative (EV*), DECIDE, hybrid AI+expert review, severity formula S, NASA-TLX, ASR bias audit. |
| `documentation/lecciones/` | The professor's theory (lessons 1–7 and 10–13). Base design arguments on it (Nielsen/ISO 9241-11, PACT, Eason stakeholders, Norman's emotional design and gulfs, Gestalt, Six Thinking Hats; VUI design and evaluation in 10–13). |
| `documentation/MATERIALES/` | Usability-testing templates. The `*_SafeMine.docx` files are the versions adapted to the project (enabled by the user on 08/12/2026); keep them consistent with the evaluation plan. |

The folder names `desing/` and `requerimentos/` are misspelled on purpose and documents link to them, so do not rename them.

## Cross-document consistency (most important)

The documents share IDs and must stay in sync when one changes:

- **IDs:** `RF-xx` / `RNF-xx` are defined in the report §4. `HU-xx` are in `propuesta.md`, with a summary in report §5. `CU-xx` are in `requerimentos/casos-de-uso.md`. Screens `P00–P09` (operario), `S01–S03` (supervisor) and `H01–H02` (HSE) are in report §10.1.
- **Traceability matrix (report §6):** every RF/RNF row names its HU and an acceptance criterion. Changing a requirement, an HU or a metric means updating the matrix row, the §5 summary and the HU's acceptance criteria.
- **Stakeholders (report §2.1):** fixed at 6 (2 primary: operario, supervisor; 2 secondary: ingeniero HSE, brigada; 2 tertiary: gerencia, comité SST). The administrador de TI is a technical support role, not a stakeholder, but it remains an actor in HU-21 and CU-11. The actor table in `requerimentos/casos-de-uso.md` must match this.
- **Platforms:** one PWA with 2 interfaces, **mobile-first**. 📱 Mobile (priority): operario P00–P09, supervisor in the field (S01 compact, S02, S03) and HSE indicators (H01, single column). 💻 Desktop: supervisor in the site office (full S01, S03) and HSE (H01–H02). Defined in report §4.1, RNF-13 and the screen inventory (§10.1), and in `arquitectura.md` D11 and §4.2. New screens must declare their interface.
- **Accessibility (report §2.3):** limited on purpose to 4 conditions (noise-induced hearing loss, gloves/reduced dexterity, low vision, color blindness). The concrete decisions there must match RNF-01/02/03, §8.1, §8.3, HU-02/04/06/24 and `arquitectura.md`. Examples: targets ≥ 20 mm with 8 mm spacing; three themes (oscuro/claro/sol directo); vibration patterns corta = escuchando, doble = enviado, larga = emergencia.
- **PC3 scope (80 %):** gate G3 in `grafo.md` = mobile interface complete. The scope numbers in `informe-avance-pc3.md` §2, the PC3 section of `roadmap.md`, the Gantt milestone `m3` and G3's dependencies must agree.
- **Architecture ↔ requirements:** `arquitectura.md` cites RNF IDs in its quality-attribute tactics (§11) and implements RF-23 (LLM provider switch through `LLM_PROVIDER=anthropic|ollama|mock`).

## Diagrams

Diagrams are Mermaid blocks embedded in the Markdown. Validate them after editing (`mmdc` is installed) by extracting each ```` ```mermaid ```` block to a `.mmd` file in a temp directory and running:

```bash
mmdc -i diagram.mmd -o diagram.svg -q
```

Note: in `erDiagram`, entity attributes go one per line. Semicolon-separated attributes fail to render.

## Sobre acciones automatizadas

- En documentation/modificaciones/ se debe crear un documento <numfecha>mod.md cuando se realice un prompt, aca detalle breve de los cambios hechos por prompt ese dia, si no existe un markdown de ese dia se crea uno.

- Cada que hagas un feature, actualiza la documentación.