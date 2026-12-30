# CodeAtlas Independent QA Report

**Date:** 2026-12-30  
**Target Version:** `codeatlas@0.1.0`  
**Project Path:** `C:\npx\codeatlas`  
**Role:** Senior QA Engineer (Independent Pre-Release Assessment)

---

## 1. Executive Summary

CodeAtlas (`0.1.0`) is a well-structured, local-first TypeScript/JavaScript dependency analysis CLI built on the TypeScript Compiler API (`typescript@5.9.3`), `commander`, `fast-glob`, `chalk`, and `ora`. All 15 existing unit tests pass, `tsc` builds cleanly with strict mode enabled, and an isolated tarball install (`npm pack` + `npm install` + `npx codeatlas`) works out of the box without executing scanned project code.

However, independent QA testing—including real-world benchmarks on `expressjs/express`, `colinhacks/zod`, and `withastro/astro`—uncovered **1 P0 (Critical)** release blocker and **2 P1 (High)** functional bugs:
1. **P0:** The unscoped package name `codeatlas` is already published on npm (`codeatlas@0.2.0`), so `npm publish` will fail.
2. **P1:** `graph.nodes` includes non-source / ignored files (e.g., `.json`, `.css`, or `dist/` files) when imported relatively, causing `graph.nodes.length` (3,569 on Astro) to diverge from `stats.totalFiles` (3,439).
3. **P1:** Only `<projectRoot>/tsconfig.json` is loaded, causing monorepo sub-package path aliases (e.g., `@/` in `zod` docs and `@shared/helper` in local fixtures) to be misclassified as unresolved or external npm packages.

**Verdict:** **NOT READY TO PUBLISH** (blocked by P0 npm name collision and P1 monorepo/graph-node bugs).

---

## 2. Project Architecture Assessment

- **Strengths:** Clean separation of concerns across `src/core/` (`scanner`, `parser`, `resolver`, `graph`, `analyzer`, `impact`, `tracer`, `exporter`), `src/commands/`, `src/types/`, and `src/utils/`. Strict TypeScript (`strict: true`) with no `any` abuse.
- **Documentation Alignment:** All 6 CLI commands advertised in `README.md` (`map`, `inspect`, `impact`, `trace`, `export`, `stats`) are genuinely implemented without placeholders.
- **Minor Gaps:** `examples/` is an empty directory; `package.json` lacks `repository`, `homepage`, and `bugs` fields; `src/commands/` and `src/cli.ts` have no automated CLI tests.

---

## 3. Build and Existing Test Results

| Check | Command | Exit Code | Result |
| --- | --- | --- | --- |
| Build | `npm run build` (`tsc`) | `0` | Clean compilation to `dist/` |
| Unit Tests | `npm test` (`vitest run`) | `0` | **3 test files passed, 15 tests passed** (1.03s) |
| Pack Dry-Run | `npm pack --dry-run` | `0` | 60 files (`dist/`, `README.md`, `LICENSE`, `package.json`), 28.4 kB packed / 120.4 kB unpacked |

---

## 4. CLI Testing

Tested `node dist/cli.js` across all commands and error paths:

| Command | Input | Exit Code | Observed Behavior |
| --- | --- | --- | --- |
| `--help` | — | `0` | Displays all 6 commands and usage examples |
| `--version` | — | `0` | Outputs `0.1.0` |
| `map` | `.` | `0` | 39 files, 102 deps, 65 local, 34 external, 3 unresolved, 3 cycles (232ms) |
| `map` | `./nonexistent-dir` | `1` | `Error: Project path does not exist: ...` (no misleading success) |
| `inspect` | `src/core/scanner.ts` | `0` | Lists 5 imports, 2 dependents, cycle status `No` |
| `inspect` | `../outside.ts` | `1` | `Error: File path is outside the project root: ../outside.ts` |
| `impact` | `src/core/scanner.ts` | `0` | Lists direct (2) and transitive (10) dependents up to depth 4 |
| `impact` | `src/does-not-exist.ts` | `1` | `Error: File not found in scanned project: src/does-not-exist.ts` |
| `trace` | `src/cli.ts src/core/scanner.ts` | `0` | Shortest path: 4 hop(s) |
| `trace` | `src/core/scanner.ts src/cli.ts --reverse` | `0` | Reverse shortest path: 4 hop(s) |
| `export` | `--format invalid` | `1` | `Error: Unsupported export format "invalid". Use "json" or "mermaid".` |
| `stats` | `.` | `0` | Lists totals, top 5 most-imported files, zero-import files, external packages |

---

## 5. Parser Testing

Verified via `tests/scanner-parser-resolver.test.ts` and an independent QA script (`qa-suite.mjs`):
- **Supported syntax verified:** Named, default, namespace (`* as`), side-effect (`import "./side"`), re-exports (`export ... from`), dynamic `import("./dyn1")` and template-literal `` import(`./dyn2`) ``, CommonJS `require(...)`, and TypeScript `import eq = require(...)`.
- **False-positive resistance:** Import-like text inside `//` comments, `/* ... */` block comments, single/double-quoted strings, and template literals was **ignored** (0 false positives).
- **Dynamic variables:** `import(someVar)` and `require(someVar)` were safely skipped without crashing.
- **Malformed syntax:** `const x = {{{; import "./still-parsed";` parsed without throwing and extracted `./still-parsed`.

---

## 6. Resolver Testing

- **Passed:** Relative imports, ESM `.js` → `.ts` extension mapping, directory `index.ts` resolution, root `tsconfig.json` `paths` + `baseUrl` + `extends` + JSONC comments, Node built-ins (`node:path`, `fs/promises`), external npm packages (`chalk`), and directory traversal rejection (`../outside-root` → `Resolved path escapes project root`).
- **Failed (see P1 bugs):**
  - Sub-directory `tsconfig.json` aliases are ignored (only root `tsconfig.json` is read).
  - Non-JS/TS local files (`.css`, `.json`, etc.) or ignored files on disk matched by `isFile(basePath)` are resolved as `local` dependencies and added as graph nodes.

---

## 7. Dependency Graph Testing

- **Passed:** Duplicate edge prevention (merging `kinds` on same `(from, to)`), isolated file retention, direct cycles (`a <-> b`), indirect cycles (`c -> d -> e -> c`), self-imports (`self -> self`), disconnected components, empty graphs, and a 2,000-node synthetic chain (0 cycles in 171.0ms).
- **Caveat (see P2 bug):** `detectCycles` caps at `maxCycles = 500` silently without flagging truncation in CLI output or stats.

---

## 8. Impact and Trace Testing

- **Passed:** Direct vs. transitive dependents, depth calculation, cyclic graph termination without infinite loops, isolated file (`totalAffected: 0`), `from === to` self-trace (`path: [file]`), unreachable node (`found: false`), reverse tracing, and `CodeAtlasError` on invalid paths.

---

## 9. Export Testing

- **Passed:** `exportToJson` produces valid JSON with `project`, `files`, `edges`, `isolatedFiles`, `externalDependencies`, `unresolvedImports`, `circularDependencies`, and `stats`. `exportToMermaid` produces valid `flowchart TD` syntax and sanitizes Next.js-style brackets (`pages/users/[id].tsx` → `n1_pages_users__id__tsx["pages/users/[id].tsx"]`). Both outputs are deterministic across runs (excluding `stats.durationMs`).

---

## 10. Real-World Repository Results

Cloned shallow copies (`--depth 1`) of three public repositories and ran `analyzeProject`:

| Repository | Files Scanned | Graph Nodes | Total Deps | Local | External (Unique) | Unresolved | Cycles | Total Time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `expressjs/express` | 148 | 148 | 425 | 160 | 265 (57) | 0 | 0 | 645 ms |
| `colinhacks/zod` | 524 | 524 | 1,468 | 698 | 732 (62) | 38 | 500 (cap) | 1,931 ms |
| `withastro/astro` | 3,439 | **3,569** | 11,747 | 3,973 | 6,719 (317) | 1,055 | 500 (cap) | 10,395 ms |

**Observations:**
- `express`: 100% clean resolution (0 unresolved, 0 cycles).
- `zod`: Accurately detected `v3` circular dependencies (`ZodError.ts -> index.ts -> external.ts -> ZodError.ts`), but 38 unresolved imports occurred in `packages/docs/` because `packages/docs/tsconfig.json` `@/*` aliases were not loaded.
- `astro`: Completed without crashing, but `graph.nodes` (3,569) exceeded `files` scanned (3,439) by 130 nodes, and 1,055 unresolved imports were mostly unbuilt `../dist/*.js` references and monorepo sub-package aliases.

---

## 11. Performance Benchmarks

Measured per-stage timings and Node.js memory usage (`process.memoryUsage()`):

| Repository | Scan (ms) | Parse (ms) | Resolve (ms) | Graph+Cycles (ms) | Process RSS | Heap Used |
| --- | --- | --- | --- | --- | --- | --- |
| `express` (148 files) | 29.2 | — | — | 15.6 | 95.1 MB | 22.4 MB |
| `zod` (524 files) | 20.5 | — | — | 30.9 | 163.9 MB | 61.0 MB |
| `astro` (3,439 files) | 381.4 | 7,480.1 | 6,392.1 | 74.0 | 169.8 MB | 36.3 MB |

**Bottlenecks:**
1. Synchronous `fs.readFileSync` + `ts.createSourceFile` per file accounts for ~52% of Astro's runtime (7.5s).
2. `resolveDependencies` performs repeated synchronous `fs.existsSync` + `fs.statSync` calls for every candidate extension/index path (~44% of Astro's runtime, 6.4s) without caching filesystem stat lookups.

---

## 12. npm Packaging Assessment

- **Tarball (`npm pack`):** Created `codeatlas-0.1.0.tgz` (60 files, 28.4 kB packed). Contains only `dist/` (`.js`, `.d.ts`, `.js.map`), `package.json`, `README.md`, and `LICENSE`. No `src/`, `tests/`, or `node_modules/` leaked.
- **Runtime Dependencies:** `chalk`, `commander`, `fast-glob`, `ora`, and `typescript` are all properly declared in `dependencies`.
- **Isolated Install Test:** Installed `codeatlas-0.1.0.tgz` into a fresh temp directory (`npm init -y && npm install <tgz>`) and ran `npx codeatlas --help` and `npx codeatlas map .` — both exited `0` and worked cleanly.
- **Blocker:** `npm view codeatlas name version` returned `name = 'codeatlas'`, `version = '0.2.0'`. The package name is already taken on the public npm registry.

---

## 13. Security Assessment

- **No Code Execution:** Tested a fixture containing `console.log('pwned'); process.exit(99);` imported by `index.ts`; `npx codeatlas map .` completed normally with exit code `0` and no side effects.
- **No File Modifications:** Scanned repositories (`express`, `zod`, `astro`, temp fixtures) were never modified.
- **Traversal Protection:** `inspect ../outside.ts` exited `1` with `Error: File path is outside the project root`; `../../../outside-root` in source imports was blocked when resolving outside `projectRoot`.
- **Malformed Files:** Handled gracefully via `ts.createSourceFile` without crashing.
- **Minor Info Disclosure (P3):** `export --format json` includes the full local filesystem path in `project.root` (e.g., `C:/npx/codeatlas`).

---

## 14. Bugs Discovered

### BUG-01 (P0 — Critical): Unscoped npm package name `codeatlas` is already taken
- **Affected file:** `package.json`
- **Reproduction:** Run `npm view codeatlas name version`.
- **Expected:** Package name is available for first-time `npm publish`.
- **Actual:** `name = 'codeatlas'`, `version = '0.2.0'` already exists on npm.
- **Suggested fix:** Rename to an available scoped or unscoped name (e.g., `@<scope>/codeatlas` or `codeatlas-cli`) and add `repository`, `homepage`, and `bugs` metadata.

### BUG-02 (P1 — High): Non-source and ignored files leak into `graph.nodes`
- **Affected files:** `src/core/resolver.ts`, `src/core/graph.ts`
- **Reproduction:** Run `analyzeProject` on `withastro/astro`.
- **Expected:** `graph.nodes.length === stats.totalFiles` (3,439).
- **Actual:** `stats.totalFiles` is `3439`, while `graph.nodes.length` is `3569` (130 extra nodes).
- **Suggested fix:** Restrict `resolveFileCandidate` exact-match `isFile(basePath)` to supported JS/TS extensions (or files present in the scanned `Set<string>`), and classify non-code assets (`.css`, `.json`, `.svg`) separately or ignore them.

### BUG-03 (P1 — High): Monorepo sub-package `tsconfig.json` aliases are ignored
- **Affected file:** `src/core/resolver.ts` (`loadTsPathConfig`)
- **Reproduction:** Run `codeatlas map .` on `C:\npx\codeatlas` (which contains `tests/fixtures/sample-app/tsconfig.json`) or `colinhacks/zod`.
- **Expected:** `@shared/helper` in `sample-app` and `@/components/*` in `zod/packages/docs` resolve locally using their nearest `tsconfig.json`.
- **Actual:** `@shared/helper` is reported as an external npm package in `stats .`, and `zod/packages/docs` aliases fail as unresolved.
- **Suggested fix:** Cache and resolve the nearest `tsconfig.json` upward from each importing file's directory rather than only loading `<projectRoot>/tsconfig.json`.

### BUG-04 (P2 — Medium): `detectCycles` silently truncates at 500 cycles
- **Affected files:** `src/core/graph.ts`, `src/commands/map.ts`, `src/commands/stats.ts`
- **Reproduction:** Run `codeatlas map` on `colinhacks/zod` or `withastro/astro`.
- **Expected:** Indicate when cycle enumeration hits the safety cap (e.g., `500+ (truncated)`).
- **Actual:** Reports `Circular dependencies: 500` as if exact.
- **Suggested fix:** Return `{ cycles, truncated }` from `detectCycles` and display `500+` when `truncated` is true.

### BUG-05 (P2 — Medium): `export --format json` embeds absolute local `project.root` path
- **Affected file:** `src/core/exporter.ts`
- **Reproduction:** Run `codeatlas export --format json`.
- **Expected:** Relative or redacted root (or opt-in flag) so exported artifacts are portable and don't leak local usernames/paths.
- **Actual:** Outputs `"root": "C:/npx/codeatlas"`.
- **Suggested fix:** Use `"."` or `path.basename(result.projectRoot)` by default.

### BUG-06 (P3 — Low): Empty `examples/` directory and missing CLI integration tests
- **Affected paths:** `examples/`, `tests/`
- **Suggested fix:** Add CLI spawn tests covering `src/cli.ts` and `src/commands/*`, and either populate `examples/` with sample outputs/projects or remove the empty folder.

---

## 15. Missing Features and Test Coverage

- **Test Coverage Gaps:** `src/cli.ts` and all 6 files in `src/commands/` have no automated tests; `tsconfig.json` `extends` + `baseUrl` and `export --output` file-writing paths were not covered in `tests/`.
- **Performance Optimization:** `resolver.ts` would benefit significantly from an in-memory `Map<string, boolean>` stat cache during large-repo resolution.

---

## 16. Recommended Fixes (Prioritised)

1. **[P0]** Rename package in `package.json` to an available npm name and add `repository`/`homepage`/`bugs` URLs.
2. **[P1]** Restrict local resolution in `resolver.ts` to valid JS/TS source files so `graph.nodes` matches `scanned` files.
3. **[P1]** Support per-directory / nearest-ancestor `tsconfig.json` discovery for monorepos.
4. **[P2]** Surface cycle truncation (`truncated: boolean`) in `detectCycles` and CLI output.
5. **[P2]** Replace absolute `project.root` in JSON export with `"."` or basename; add filesystem stat caching in `resolver.ts`.
6. **[P3]** Add CLI integration tests in `tests/` and populate or remove `examples/`.

---

## 17. Final Release Readiness Verdict

### **NOT READY TO PUBLISH**

While the core AST parser, BFS tracer/impact analyzer, and tarball packaging are solid, CodeAtlas cannot be published as-is because the `codeatlas` npm package name is already taken (**P0**), and real-world monorepo testing exposed **P1** bugs in graph node consistency and sub-package `tsconfig.json` resolution. Resolving the P0 and P1 items above will bring it to release readiness.
