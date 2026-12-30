import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeProject } from "../src/core/analyzer.js";
import { buildGraph, detectCycles } from "../src/core/graph.js";
import type { ResolvedDependency } from "../src/types/index.js";

const SAMPLE_APP = path.resolve(__dirname, "fixtures/sample-app");
const CYCLIC_APP = path.resolve(__dirname, "fixtures/cyclic-app");

describe("dependency graph and cycle detection", () => {
  it("prevents duplicate edges and preserves isolated files", () => {
    const files = ["a.ts", "b.ts", "isolated.ts"];
    const deps: ResolvedDependency[] = [
      {
        from: "a.ts",
        specifier: "./b.js",
        to: "b.ts",
        kind: "static-import",
        line: 1,
        resolved: true,
        type: "local"
      },
      {
        from: "a.ts",
        specifier: "./b.js",
        to: "b.ts",
        kind: "dynamic-import",
        line: 3,
        resolved: true,
        type: "local"
      }
    ];

    const graph = buildGraph(files, deps);
    expect(graph.nodes).toEqual(["a.ts", "b.ts", "isolated.ts"]);
    expect(graph.edges).toEqual([
      {
        from: "a.ts",
        to: "b.ts",
        kinds: ["dynamic-import", "static-import"]
      }
    ]);
    expect(graph.outgoing.get("a.ts")).toEqual(["b.ts"]);
    expect(graph.incoming.get("b.ts")).toEqual(["a.ts"]);
    expect(graph.isolated).toEqual(["isolated.ts"]);
  });

  it("detects direct, indirect, and self cycles without duplicates across disconnected components", async () => {
    const result = await analyzeProject(CYCLIC_APP);

    const cycleStrings = result.cycles.map((c) => c.join(" -> "));

    expect(cycleStrings).toContain("a.ts -> b.ts -> a.ts");
    expect(cycleStrings).toContain("c.ts -> d.ts -> e.ts -> c.ts");
    expect(cycleStrings).toContain("self.ts -> self.ts");

    // Ensure no duplicate rotations are reported
    expect(result.cycles.length).toBe(3);

    // Ensure acyclic disconnected component is not flagged
    expect(cycleStrings.some((c) => c.includes("x.ts"))).toBe(false);
  });

  it("reports zero cycles on an acyclic project", async () => {
    const result = await analyzeProject(SAMPLE_APP);
    expect(result.cycles).toEqual([]);
    expect(result.graph.isolated).toEqual([
      "src/broken.ts",
      "src/isolated.ts"
    ]);
  });

  it("handles empty graphs safely", () => {
    const graph = buildGraph([], []);
    expect(detectCycles(graph)).toEqual({ cycles: [], truncated: false });
  });
});
