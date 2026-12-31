<div align="center">

```text
   ______          __     ___   __  __           
  / ____/___  ____/ /__  /   | / /_/ /___ ______ 
 / /   / __ \/ __  / _ \/ /| |/ __/ / __ `/ ___/ 
/ /___/ /_/ / /_/ /  __/ ___ / /_/ / /_/ (__  )  
\____/\____/\__,_/\___/_/  |_\__/_/\__,_/____/   
```

### X-ray vision for JavaScript & TypeScript codebases — straight from your terminal.

**Zero API keys. Zero code execution. Pure TypeScript Compiler API speed.**

[![npm version](https://img.shields.io/npm/v/codeatlas-ts.svg?style=flat-square&color=cb3837)](https://www.npmjs.com/package/codeatlas-ts)
[![CI](https://img.shields.io/github/actions/workflow/status/amannarang04/codeatlas/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/amannarang04/codeatlas/actions)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)
[![Local-First](https://img.shields.io/badge/100%25-Local--First-00b894?style=flat-square)](#-security--safety-guarantees)

[Quick Start](#-quick-start) • [Commands](#-cli-commands) • [Benchmarks](#-real-world-benchmarks) • [How It Works](#-how-it-works) • [Security](#-security--safety-guarantees)

<br />

<img src="assets/demo.svg" alt="CodeAtlas CLI Demo" width="820" />

</div>

---

## ⚡ One Command. Total Visibility.

```bash
npx codeatlas-ts map .
```

Stop grepping through hundreds of files before refactoring. **CodeAtlas** parses your entire JS/TS project using the official **TypeScript Compiler API**, builds a directed dependency graph, catches hidden cycles, traces shortest import chains, and calculates the exact blast radius of any file change in milliseconds.

| Without CodeAtlas | With CodeAtlas |
| --- | --- |
| Manually `grep` imports across folders | `codeatlas impact <file>` shows every direct & transitive dependent with depth |
| Guess how module A reaches module B | `codeatlas trace <from> <to>` computes the exact shortest path via BFS |
| Discover circular imports in production | `codeatlas map .` catches direct, indirect, and self-cycles using Johnson's algorithm |
| Outdated hand-drawn architecture diagrams | `codeatlas export --format mermaid` generates live diagrams from real code |
| Slow, risky AI uploads or API keys | **100% offline, deterministic, and never executes a single line of your code** |

---

## 🚀 Quick Start

```bash
# Run instantly with npx (no install needed)
npx codeatlas-ts map .

# Or install globally for everyday use
npm install -g codeatlas-ts
codeatlas map .
```

> **Tip:** Installing `codeatlas-ts` gives you both `codeatlas` and `codeatlas-ts` commands.

---

## 🛠 CLI Commands

### 1. `map` — Repository X-Ray
Scan an entire codebase and get an instant health & dependency summary:

```bash
codeatlas map .
```

```text
CodeAtlas Repository Map
Root: /your/project

  Files discovered:     39
  Dependencies found:   102
  Local imports:        65
  External imports:     34 (10 unique packages)
  Unresolved imports:   0
  Circular dependencies: 0
  Analysis duration:    185ms
```

Add `--verbose` (`-v`) to inspect every local edge and unresolved import reason.

---

### 2. `impact` — Blast Radius Analysis
Before touching a core file, see every module that directly or transitively depends on it:

```bash
codeatlas impact src/core/scanner.ts
# Limit the analysis to direct dependents and one further hop
codeatlas impact src/core/scanner.ts --depth 2
```

Omit `--depth` for the complete reverse dependency graph. A non-negative integer limits the analysis to that many hops: `0` returns no dependents, `1` returns direct dependents only. The reported maximum dependency depth is the deepest dependent actually reached.

```text
CodeAtlas Impact Analysis

Target: src/core/scanner.ts

Direct dependents:
  src/core/analyzer.ts

Transitive dependents:
  src/commands/common.ts (depth 2)
  src/commands/map.ts (depth 3)
  src/cli.ts (depth 4)

Total potentially affected files: 4
Maximum dependency depth:       4
Note: Impact reflects static/dynamic import reachability, not guaranteed runtime breakage.
```

---

### 3. `trace` — Shortest Path Finder
Find the shortest import chain between any two files (or use `--reverse` to trace upward):

```bash
codeatlas trace src/cli.ts src/core/scanner.ts
```

```text
CodeAtlas Dependency Trace
Direction: imports (from -> to)

src/cli.ts
  ↓
src/commands/export.ts
  ↓
src/commands/common.ts
  ↓
src/core/analyzer.ts
  ↓
src/core/scanner.ts

Shortest path length: 4 hop(s)
```

---

### 4. `inspect` — File Deep-Dive
Check a single file's outgoing imports (local, external, unresolved with line numbers), incoming dependents, and cycle participation:

```bash
codeatlas inspect src/core/scanner.ts
```

---

### 5. `stats` — Architectural Hotspots
Spot your most-imported core files, zero-dependency leaf modules, isolated files, and external package footprint:

```bash
codeatlas stats .
```

---

### 6. `export` — Mermaid & JSON Graph Exports
Generate live architecture diagrams for PRs/docs or pipe JSON into CI scripts:

```bash
# Auto-fenced Mermaid flowchart in Markdown
codeatlas export --format mermaid --output dependency-graph.md

# Machine-readable JSON to stdout
codeatlas export --format json > graph.json
```

```mermaid
flowchart TD
  n0_src_cli_ts["src/cli.ts"]
  n1_src_core_analyzer_ts["src/core/analyzer.ts"]
  n2_src_core_scanner_ts["src/core/scanner.ts"]

  n0_src_cli_ts --> n1_src_core_analyzer_ts
  n1_src_core_analyzer_ts --> n2_src_core_scanner_ts
```

---

## 📊 Real-World Benchmarks

Tested locally against real open-source repositories (Windows 11, Node.js):

| Repository | Files Scanned | Dependencies | Cycles Found | Total Time |
| --- | ---: | ---: | ---: | ---: |
| **[expressjs/express](https://github.com/expressjs/express)** | 148 | 425 | 0 | **645 ms** |
| **[colinhacks/zod](https://github.com/colinhacks/zod)** | 524 | 1,468 | 500+ *(v3)* | **1.93 s** |
| **[withastro/astro](https://github.com/withastro/astro)** | 3,439 | 11,747 | 500+ | **8.75 s** |

---

## 🧠 How It Works

```mermaid
flowchart LR
  A["1. Scanner<br/>(fast-glob)"] --> B["2. AST Parser<br/>(TypeScript API)"]
  B --> C["3. Resolver<br/>(ESM + Monorepo tsconfig)"]
  C --> D["4. Graph Builder<br/>(Directed + Deduplicated)"]
  D --> E["5. Cycle Detector<br/>(Tarjan SCC + Johnson)"]
  D --> F["6. Impact & Tracer<br/>(BFS / Reverse BFS)"]
  D --> G["7. Exporter<br/>(Mermaid & JSON)"]
```

- **No regex hacks:** Uses `ts.createSourceFile` AST traversal—comments, strings, and template literals containing import-like text produce zero false positives.
- **Monorepo-aware:** Walks upward from each importing file to resolve its nearest `tsconfig.json` (`paths`, `baseUrl`, `extends`, and JSONC comments) with in-memory stat caching.
- **ESM + CJS ready:** Handles static imports, `export ... from` re-exports, `import()`, `require()`, `import = require()`, and TypeScript's `.js` → `.ts` ESM extension convention.

<details>
<summary><strong>📁 Project Architecture</strong></summary>

```text
src/
├── cli.ts              # Commander.js CLI entrypoint
├── commands/           # map, inspect, impact, trace, export, stats
├── core/
│   ├── scanner.ts      # File discovery with safe default ignores
│   ├── parser.ts       # TypeScript Compiler API AST import extractor
│   ├── resolver.ts     # Cached local, monorepo tsconfig, and external resolver
│   ├── graph.ts        # Directed dependency graph & Johnson's cycle detection
│   ├── analyzer.ts     # End-to-end analysis pipeline
│   ├── impact.ts       # Reverse-BFS potential impact analyzer
│   ├── tracer.ts       # BFS shortest-path tracer
│   └── exporter.ts     # Mermaid and JSON serializers
├── types/              # Strict TypeScript interfaces
└── utils/              # Cross-platform path normalization & error helpers
```

</details>

<details>
<summary><strong>📋 Full CLI Reference</strong></summary>

| Command | Description | Options |
| --- | --- | --- |
| `codeatlas map [path]` | Scan repository and summarize dependencies & cycles | `-v, --verbose` |
| `codeatlas inspect <file>` | Inspect a file's imports, dependents, and cycles | `-p, --project <path>` |
| `codeatlas impact <file>` | Show direct and transitive dependents of a file | `-p, --project <path>` |
| `codeatlas trace <from> <to>` | Find shortest dependency path between two files | `-p, --project <path>`, `-r, --reverse` |
| `codeatlas export [path]` | Export dependency graph as Mermaid or JSON | `-f, --format <mermaid\|json>`, `-o, --output <file>` |
| `codeatlas stats [path]` | Display project-wide dependency statistics | — |

</details>

---

## 🔒 Security & Safety Guarantees

- **Zero code execution:** Scanned files are parsed purely as ASTs—top-level side effects in target repos never run.
- **Read-only:** Never modifies, installs, or writes anything inside scanned repositories.
- **Path-traversal protection:** Rejects CLI file arguments and relative imports that escape the project root.
- **Zero telemetry:** No network requests, no analytics, no data leaves your machine.

---

## ⚠️ Supported Languages & Limitations

- **Supported:** `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`.
- **Ignored by default:** `node_modules`, `.git`, `dist`, `build`, `coverage`, `.next`, `.nuxt`, `.turbo`, `.cache`, `out`.
- **Limitations:**
  - Computed dynamic imports (e.g. `import(variable)`) are skipped; only string-literal specifiers are extracted.
  - Workspace package-to-package links (`workspace:*`) without `tsconfig.json` `paths` are classified as external.
  - Elementary cycle enumeration is capped at `500` cycles on heavily tangled graphs and flagged as truncated (`500+`).

---

## 💻 Development & Contributing

```bash
git clone https://github.com/amannarang04/codeatlas.git
cd codeatlas
npm install
npm run build
npm test
```

Try it on the included sample project:

```bash
npm run dev -- map examples/basic-ts-app
```

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## 🗺 Roadmap

- [ ] Configurable ignore patterns via `.codeatlasrc` / CLI flags
- [ ] Monorepo workspace package-to-package resolution
- [ ] Git diff impact mode (`codeatlas impact --diff main`)
- [ ] Graphviz (`.dot`) export format

## 📄 License

MIT © [CodeAtlas Contributors](LICENSE)
