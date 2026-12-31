import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { analyzeProject } from "../src/core/analyzer.js";
import { analyzeImpact } from "../src/core/impact.js";

const SAMPLE_APP = path.resolve(__dirname, "fixtures/sample-app");
const CYCLIC_APP = path.resolve(__dirname, "fixtures/cyclic-app");

describe("bounded impact analysis", () => {
  it("bounds reverse traversal to the requested number of dependency hops", async () => {
    const result = await analyzeProject(SAMPLE_APP);
    const target = "src/shared/math.cjs";
    const getIncoming = vi.spyOn(result.graph.incoming, "get");
    try {
      expect(analyzeImpact(result.graph, target, 0)).toEqual({
        target,
        directDependents: [],
        transitiveDependents: [],
        totalAffected: 0,
        maxDepth: 0
      });
      getIncoming.mockClear();
      expect(analyzeImpact(result.graph, target, 1)).toEqual({
        target,
        directDependents: ["src/shared/helper.ts"],
        transitiveDependents: [],
        totalAffected: 1,
        maxDepth: 1
      });
      expect(getIncoming.mock.calls).toEqual([[target]]);
      expect(analyzeImpact(result.graph, target, 2)).toEqual(
        analyzeImpact(result.graph, target)
      );
      expect(analyzeImpact(result.graph, target, 10).maxDepth).toBe(2);
    } finally {
      getIncoming.mockRestore();
    }
  });

  it("keeps depth limits cycle-safe and excludes the target from results", async () => {
    const result = await analyzeProject(CYCLIC_APP);
    expect(analyzeImpact(result.graph, "b.ts", 1)).toEqual({
      target: "b.ts",
      directDependents: ["a.ts"],
      transitiveDependents: [],
      totalAffected: 1,
      maxDepth: 1
    });
    expect(analyzeImpact(result.graph, "b.ts", 2)).toEqual(
      analyzeImpact(result.graph, "b.ts")
    );
  });

  it.each([-1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])(
    "rejects an invalid impact depth (%s)", async (depth) => {
      const result = await analyzeProject(SAMPLE_APP);
      expect(() => analyzeImpact(result.graph, "src/shared/math.cjs", depth)).toThrow(
        /non-negative safe integer/
      );
    }
  );
});
