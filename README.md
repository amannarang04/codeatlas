<div align="center">

# CodeAtlas

**Local-first codebase intelligence CLI for JavaScript and TypeScript repositories.**

Map dependencies, detect circular imports, trace shortest paths, and estimate change impact—directly from your terminal, with zero API keys or code execution.

[![npm version](https://img.shields.io/npm/v/codeatlas-ts.svg)](https://www.npmjs.com/package/codeatlas-ts)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg)](https://www.typescriptlang.org/)

</div>

---

## Why CodeAtlas?

When joining an unfamiliar repository or reviewing a high-risk pull request, grepping for imports quickly falls short. You need fast, reliable answers to practical questions:

- **What could break if I edit this file?** → `codeatlas impact`
- **How does module A reach module B?** → `codeatlas trace`
- **Where are the hidden circular dependencies?** → `codeatlas map`
- **Which files are architectural hubs vs. unused/isolated?** → `codeatlas stats`
- **How do I document this architecture for my team?** → `codeatlas export --format mermaid`

CodeAtlas parses your repository locally using the **TypeScript Compiler API**, builds a directed dependency graph, and answers these questions in milliseconds.

---

## Quick Start

Run directly without installing:

```bash
npx codeatlas-ts map .
```

Or install globally:

```bash
npm install -g codeatlas-ts
codeatlas map .
```

*(Both `codeatlas` and `codeatlas-ts` binaries are provided.)*

---

## Features

- **AST-Based Import Extraction** — Uses the TypeScript Compiler API (never regexes) to extract:
  - Static ES imports (named, default, namespace, side-effect)
  - Re-exports (`export ... from`)
  - Dynamic imports (`import("...")`)
  - CommonJS `require("...")` and TypeScript `import ... = require("...")`
- **Smart Module Resolution** — Handles `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`, ESM `.js` → `.ts` extension mapping, directory `index` files, `tsconfig.json` `paths` & `baseUrl` aliases (including monorepo sub-packages), Node.js built-ins, and external npm packages.
- **Circular Dependency Detection** — Uses Johnson's algorithm over strongly connected components to find direct, indirect, and self-import cycles without duplicate rotations.
- **Change Impact Analysis** — Reverse-BFS traversal separating direct dependents from transitive dependents with depth tracking.
- **Shortest Path Tracing** — BFS shortest-path finder in both forward (`imports`) and reverse (`imported-by`) directions.
- **Visual & Machine-Readable Exports** — Generates valid Mermaid `flowchart TD` diagrams (auto-fenced for `.md` files) and deterministic JSON reports.
- **Safe & Offline by Design** — Never executes project code, never modifies scanned files, never makes network calls, and blocks directory traversal outside the project root.

---

## Usage Examples

### 1. Map a Repository

```bash
codeatlas map .
```

```text
CodeAtlas Repository Map
Root: /path/to/your-project

  Files discovered:     39
  Dependencies found:   102
  Local imports:        65
  External imports:     34 (10 unique packages)
  Unresolved imports:   0
  Circular dependencies: 0
  Analysis duration:    185ms
```

Use `--verbose` (`-v`) to print all local dependency edges and unresolved import details.

### 2. Analyze Potential Impact

```bash
codeatlas impact src/core/scanner.ts
```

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

### 3. Trace Shortest Dependency Path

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

Use `--reverse` (`-r`) to trace in the reverse-dependent direction.

### 4. Inspect a Single File

```bash
codeatlas inspect src/core/scanner.ts
```

Shows the file's local, external, and unresolved imports (with line numbers and import kinds), incoming dependents, and any dependency cycles it participates in.

### 5. View Project Statistics

```bash
codeatlas stats .
```

Displays total files, edges, external package count, cycle count, isolated files, files with no local dependencies, and the top 5 most-imported files.

### 6. Export Dependency Graph

```bash
# Export a Mermaid flowchart wrapped in Markdown
codeatlas export --format mermaid --output dependency-graph.md

# Export machine-readable JSON to stdout (pipe-friendly)
codeatlas export --format json > graph.json
```

Example Mermaid output:

```mermaid
flowchart TD
  n0_src_cli_ts["src/cli.ts"]
  n1_src_core_analyzer_ts["src/core/analyzer.ts"]
  n2_src_core_scanner_ts["src/core/scanner.ts"]

  n0_src_cli_ts --> n1_src_core_analyzer_ts
  n1_src_core_analyzer_ts --> n2_src_core_scanner_ts
```

---

## CLI Command Reference

| Command | Description | Options |
| --- | --- | --- |
| `codeatlas map [path]` | Scan repository and summarize dependencies & cycles | `-v, --verbose` |
| `codeatlas inspect <file>` | Inspect a file's imports, dependents, and cycles | `-p, --project <path>` |
| `codeatlas impact <file>` | Show direct and transitive dependents of a file | `-p, --project <path>` |
| `codeatlas trace <from> <to>` | Find shortest dependency path between two files | `-p, --project <path>`, `-r, --reverse` |
| `codeatlas export [path]` | Export dependency graph as Mermaid or JSON | `-f, --format <mermaid\|json>`, `-o, --output <file>` |
| `codeatlas stats [path]` | Display project-wide dependency statistics | — |

Run `codeatlas --help` or `codeatlas <command> --help` for full details.

---

## Architecture

```text
src/
├── cli.ts              # Commander.js CLI entrypoint
├── commands/           # Command handlers (map, inspect, impact, trace, export, stats)
├── core/
│   ├── scanner.ts      # fast-glob file discovery with safe default ignores
│   ├── parser.ts       # TypeScript Compiler API AST import extractor
│   ├── resolver.ts     # Cached local, monorepo tsconfig alias, and external resolver
│   ├── graph.ts        # Directed dependency graph & Johnson's cycle detection
│   ├── analyzer.ts     # End-to-end analysis pipeline
│   ├── impact.ts       # Reverse-BFS potential impact analyzer
│   ├── tracer.ts       # BFS shortest-path tracer
│   └── exporter.ts     # Mermaid and JSON serializers
├── types/              # Shared TypeScript interfaces
└── utils/              # Cross-platform path normalization & error helpers
```

---

## Supported Languages & Limitations

- **Supported:** JavaScript (`.js`, `.jsx`, `.mjs`, `.cjs`) and TypeScript (`.ts`, `.tsx`, `.mts`, `.cts`).
- **Default Ignored Directories:** `node_modules`, `.git`, `dist`, `build`, `coverage`, `.next`, `.nuxt`, `.turbo`, `.cache`, `out`.
- **Limitations:**
  - Only string-literal module specifiers are extracted; computed dynamic imports (e.g., `import(variable)`) are skipped.
  - Monorepo workspace package-to-package imports (`workspace:*`) and custom bundler virtual modules are classified as external/unresolved unless mapped via `tsconfig.json` `paths`.
  - Cycle enumeration caps at 500 elementary cycles on large tangled graphs and marks the count as truncated (`500+`).
  - Impact analysis reflects static/dynamic import reachability, not runtime call-graph execution.

---

## Development & Testing

```bash
git clone https://github.com/amannn11/codeatlas.git
cd codeatlas
npm install
npm run build
npm test
```

Run the CLI in development mode without building:

```bash
npm run dev -- map examples/basic-ts-app
```

---

## Contributing

Contributions, bug reports, and feature requests are welcome!  
Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before opening a pull request.

## Roadmap

- [ ] Configurable ignore patterns via `.codeatlasrc` / CLI flags
- [ ] Monorepo workspace package-to-package resolution
- [ ] Git diff impact mode (`codeatlas impact --diff main`)
- [ ] Graphviz (`.dot`) export format

## License

MIT © [CodeAtlas Contributors](LICENSE)
