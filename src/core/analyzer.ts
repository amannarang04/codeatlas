import path from "node:path";
import type {
  AnalysisResult,
  MissingDependency,
  RawImport
} from "../types/index.js";
import { buildGraph, detectCycles } from "./graph.js";
import { parseImports } from "./parser.js";
import { resolveDependencies } from "./resolver.js";
import { scanProject, type ScanOptions } from "./scanner.js";

/**
 * Runs the complete CodeAtlas analysis pipeline on a project directory:
 * scan -> parse -> resolve -> build graph -> detect cycles -> compute stats.
 */
export async function analyzeProject(
  rootPath: string,
  scanOptions: ScanOptions = {}
): Promise<AnalysisResult> {
  const startTime = performance.now();
  const projectRoot = path.resolve(rootPath);

  const files = await scanProject(projectRoot, scanOptions);

  const allRawImports: RawImport[] = [];
  for (const relFile of files) {
    const absFile = path.resolve(projectRoot, relFile);
    const imports = parseImports(absFile, relFile);
    allRawImports.push(...imports);
  }

  const dependencies = resolveDependencies(allRawImports, projectRoot);
  const graph = buildGraph(files, dependencies);
  const { cycles, truncated: cyclesTruncated } = detectCycles(graph);

  const externalPackageSet = new Set<string>();
  const missingDependencies: MissingDependency[] = [];

  let localCount = 0;
  let externalCount = 0;
  let unresolvedCount = 0;

  for (const dep of dependencies) {
    if (dep.type === "local") {
      localCount++;
    } else if (dep.type === "external") {
      externalCount++;
      externalPackageSet.add(dep.to);
    } else {
      unresolvedCount++;
      missingDependencies.push({
        from: dep.from,
        specifier: dep.specifier,
        kind: dep.kind,
        line: dep.line,
        reason: dep.reason ?? "Unresolved dependency"
      });
    }
  }

  const externalPackages = Array.from(externalPackageSet).sort();
  const durationMs = Math.max(1, Math.round(performance.now() - startTime));

  return {
    projectRoot,
    files,
    dependencies,
    externalPackages,
    missingDependencies,
    graph,
    cycles,
    cyclesTruncated,
    stats: {
      totalFiles: files.length,
      totalDependencies: dependencies.length,
      localDependencies: localCount,
      externalDependencies: externalCount,
      unresolvedDependencies: unresolvedCount,
      uniqueExternalPackages: externalPackages.length,
      graphEdges: graph.edges.length,
      isolatedFiles: graph.isolated.length,
      cycleCount: cycles.length,
      cyclesTruncated,
      durationMs
    }
  };
}
