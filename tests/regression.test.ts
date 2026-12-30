import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { analyzeProject } from "../src/core/analyzer.js";
import { exportToJson } from "../src/core/exporter.js";
import { buildGraph, detectCycles } from "../src/core/graph.js";
import type { ResolvedDependency } from "../src/types/index.js";

const tempDirs: string[] = [];

function makeTempProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codeatlas-reg-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("regression tests for QA bugs", () => {
  it("does not add non-source assets or ignored dist files as extra graph nodes", async () => {
    const root = makeTempProject();
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.mkdirSync(path.join(root, "dist"), { recursive: true });

    fs.writeFileSync(path.join(root, "src/styles.css"), "body {}");
    fs.writeFileSync(path.join(root, "src/data.json"), '{"ok":true}');
    fs.writeFileSync(path.join(root, "dist/built.js"), "export const b = 1;");
    fs.writeFileSync(
      path.join(root, "src/app.ts"),
      `import "./styles.css";\nimport data from "./data.json";\nimport { b } from "../dist/built.js";\nexport { data, b };\n`
    );

    const result = await analyzeProject(root);
    expect(result.files).toEqual(["src/app.ts"]);
    expect(result.graph.nodes).toEqual(["src/app.ts"]);
    expect(result.graph.nodes.length).toBe(result.stats.totalFiles);
  });

  it("resolves monorepo sub-package tsconfig.json path aliases without misclassifying as external", async () => {
    const root = makeTempProject();
    fs.mkdirSync(path.join(root, "packages/web/src/components"), {
      recursive: true
    });
    fs.writeFileSync(
      path.join(root, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { target: "ES2022" } })
    );
    fs.writeFileSync(
      path.join(root, "packages/web/tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          baseUrl: ".",
          paths: {
            "@web/*": ["src/*"]
          }
        }
      })
    );
    fs.writeFileSync(
      path.join(root, "packages/web/src/components/Button.ts"),
      "export const Button = () => 'btn';"
    );
    fs.writeFileSync(
      path.join(root, "packages/web/src/page.ts"),
      `import { Button } from "@web/components/Button";\nexport default Button;\n`
    );

    const result = await analyzeProject(root);
    expect(result.externalPackages).toEqual([]);
    expect(result.missingDependencies).toEqual([]);
    expect(result.graph.edges).toEqual([
      {
        from: "packages/web/src/page.ts",
        to: "packages/web/src/components/Button.ts",
        kinds: ["static-import"]
      }
    ]);
  });

  it("reports truncated=true when cycle count reaches maxCycles", () => {
    const files = ["a.ts", "b.ts", "c.ts", "d.ts"];
    const deps: ResolvedDependency[] = [
      { from: "a.ts", specifier: "./a", to: "a.ts", kind: "static-import", line: 1, resolved: true, type: "local" },
      { from: "b.ts", specifier: "./b", to: "b.ts", kind: "static-import", line: 1, resolved: true, type: "local" },
      { from: "c.ts", specifier: "./c", to: "c.ts", kind: "static-import", line: 1, resolved: true, type: "local" }
    ];
    const graph = buildGraph(files, deps);
    const res = detectCycles(graph, 2);
    expect(res.cycles.length).toBe(2);
    expect(res.truncated).toBe(true);
  });

  it("omits machine-specific absolute root path from JSON export", async () => {
    const root = makeTempProject();
    fs.writeFileSync(path.join(root, "index.ts"), "export const x = 1;\n");
    const result = await analyzeProject(root);
    const parsed = JSON.parse(exportToJson(result)) as {
      project: { name: string; root: string };
      cyclesTruncated: boolean;
    };
    expect(parsed.project.root).toBe(".");
    expect(parsed.cyclesTruncated).toBe(false);
  });
});
