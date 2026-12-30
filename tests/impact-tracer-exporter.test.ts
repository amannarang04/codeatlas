import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeProject } from "../src/core/analyzer.js";
import { exportToDot, exportToJson, exportToMermaid } from "../src/core/exporter.js";
import { analyzeImpact } from "../src/core/impact.js";
import { traceDependencyPath } from "../src/core/tracer.js";
import { CodeAtlasError } from "../src/utils/errors.js";

const SAMPLE_APP = path.resolve(__dirname, "fixtures/sample-app");
const CYCLIC_APP = path.resolve(__dirname, "fixtures/cyclic-app");

describe("impact analysis, path tracing, and exports", () => {
  it("computes direct and transitive dependents with depth", async () => {
    const result = await analyzeProject(SAMPLE_APP);
    const impact = analyzeImpact(result.graph, "src/shared/helper.ts");

    expect(impact.directDependents).toEqual([
      "src/barrel.ts",
      "src/index.ts"
    ]);
    expect(impact.transitiveDependents).toEqual([]);
    expect(impact.totalAffected).toBe(2);
    expect(impact.maxDepth).toBe(1);

    const mathImpact = analyzeImpact(result.graph, "src/shared/math.cjs");
    expect(mathImpact.directDependents).toEqual(["src/shared/helper.ts"]);
    expect(mathImpact.transitiveDependents).toEqual([
      { file: "src/barrel.ts", depth: 2 },
      { file: "src/index.ts", depth: 2 }
    ]);
    expect(mathImpact.totalAffected).toBe(3);
    expect(mathImpact.maxDepth).toBe(2);
  });

  it("handles cyclic graphs in impact analysis without infinite loops", async () => {
    const result = await analyzeProject(CYCLIC_APP);
    const impact = analyzeImpact(result.graph, "b.ts");

    expect(impact.directDependents).toEqual(["a.ts"]);
    expect(impact.transitiveDependents).toEqual([
      { file: "entry.ts", depth: 2 }
    ]);
    expect(impact.totalAffected).toBe(2);
  });

  it("throws CodeAtlasError for invalid impact target", async () => {
    const result = await analyzeProject(SAMPLE_APP);
    expect(() => analyzeImpact(result.graph, "src/nope.ts")).toThrow(
      CodeAtlasError
    );
  });

  it("finds shortest dependency path using BFS and handles unreachable nodes", async () => {
    const result = await analyzeProject(SAMPLE_APP);

    const forward = traceDependencyPath(
      result.graph,
      "src/index.ts",
      "src/shared/math.cjs"
    );
    expect(forward).toEqual({
      from: "src/index.ts",
      to: "src/shared/math.cjs",
      direction: "forward",
      found: true,
      path: [
        "src/index.ts",
        "src/shared/helper.ts",
        "src/shared/math.cjs"
      ]
    });

    const unreachable = traceDependencyPath(
      result.graph,
      "src/index.ts",
      "src/isolated.ts"
    );
    expect(unreachable.found).toBe(false);
    expect(unreachable.path).toEqual([]);

    const reverse = traceDependencyPath(
      result.graph,
      "src/shared/math.cjs",
      "src/index.ts",
      "reverse"
    );
    expect(reverse.found).toBe(true);
    expect(reverse.path).toEqual([
      "src/shared/math.cjs",
      "src/shared/helper.ts",
      "src/index.ts"
    ]);
  });

  it("handles cycles safely in shortest path tracing and validates file inputs", async () => {
    const result = await analyzeProject(CYCLIC_APP);
    const trace = traceDependencyPath(result.graph, "entry.ts", "b.ts");
    expect(trace.found).toBe(true);
    expect(trace.path).toEqual(["entry.ts", "a.ts", "b.ts"]);

    const noPath = traceDependencyPath(result.graph, "entry.ts", "y.ts");
    expect(noPath.found).toBe(false);

    expect(() =>
      traceDependencyPath(result.graph, "missing.ts", "a.ts")
    ).toThrow(CodeAtlasError);
  });

  it("exports DOT including isolated files and directed local edges", async () => {
    const result = await analyzeProject(SAMPLE_APP);
    const dot = exportToDot(result);

    expect(dot.startsWith("digraph dependencies {\n")).toBe(true);
    expect(dot).toContain('[label="src/isolated.ts"];');
    expect(dot).toMatch(/n\d+_src_index_ts -> n\d+_src_shared_helper_ts;/);
    expect(dot.match(/ -> /g)).toHaveLength(result.graph.edges.length);
    expect(dot.endsWith("}\n")).toBe(true);
  });

  it("quotes DOT labels and distinguishes paths with the same slug", async () => {
    const result = await analyzeProject(SAMPLE_APP);
    result.graph.nodes = ["a-b.ts", "a_b.ts", 'say "hi".ts'];
    result.graph.edges = [{ from: "a-b.ts", to: "a_b.ts", kinds: ["static-import"] }];

    const dot = exportToDot(result);
    expect(dot).toContain('n0_a_b_ts [label="a-b.ts"];');
    expect(dot).toContain('n1_a_b_ts [label="a_b.ts"];');
    expect(dot).toContain('n0_a_b_ts -> n1_a_b_ts;');
    expect(dot).toContain('[label="say \\"hi\\".ts"];');
  });

  it("exports valid Mermaid flowchart and machine-readable JSON", async () => {
    const result = await analyzeProject(SAMPLE_APP);

    const mermaid = exportToMermaid(result);
    expect(mermaid.startsWith("flowchart TD\n")).toBe(true);
    expect(mermaid).toContain('["src/index.ts"]');
    expect(mermaid).toContain('["src/isolated.ts"]');
    expect(mermaid).toContain(" --> ");

    const jsonRaw = exportToJson(result);
    const parsed = JSON.parse(jsonRaw) as Record<string, unknown>;
    expect(parsed).toHaveProperty("project");
    expect(parsed).toHaveProperty("files");
    expect(parsed).toHaveProperty("edges");
    expect(parsed).toHaveProperty("externalDependencies");
    expect(parsed).toHaveProperty("unresolvedImports");
    expect(parsed).toHaveProperty("circularDependencies");
    expect(parsed).toHaveProperty("stats");
  });
});
