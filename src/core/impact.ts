import type {
  DependencyGraph,
  ImpactReport,
  TransitiveDependent
} from "../types/index.js";
import { CodeAtlasError } from "../utils/errors.js";

/**
 * Computes direct and transitive dependents of targetFile using BFS over
 * the reverse dependency graph (incoming edges). Safe against cycles.
 * When provided, maxDepth is the inclusive hop limit; zero visits no dependents.
 */
export function analyzeImpact(
  graph: DependencyGraph,
  targetFile: string,
  maxDepth?: number
): ImpactReport {
  if (!graph.incoming.has(targetFile)) {
    throw new CodeAtlasError(
      `Target file is not part of the scanned project: ${targetFile}`
    );
  }

  if (maxDepth !== undefined && (!Number.isSafeInteger(maxDepth) || maxDepth < 0)) {
    throw new CodeAtlasError("Impact depth must be a non-negative safe integer");
  }

  const visited = new Set<string>([targetFile]);
  const queue: Array<{ file: string; depth: number }> = [];

  const directSet = new Set<string>(
    maxDepth === 0 ? [] : graph.incoming.get(targetFile) ?? []
  );
  const directDependents = Array.from(directSet).sort();

  for (const dep of directDependents) {
    if (!visited.has(dep)) {
      visited.add(dep);
      queue.push({ file: dep, depth: 1 });
    }
  }

  const transitiveDependents: TransitiveDependent[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (maxDepth !== undefined && current.depth >= maxDepth) {
      continue;
    }
    const callers = (graph.incoming.get(current.file) ?? []).slice().sort();

    for (const caller of callers) {
      if (!visited.has(caller)) {
        visited.add(caller);
        const nextDepth = current.depth + 1;
        transitiveDependents.push({ file: caller, depth: nextDepth });
        queue.push({ file: caller, depth: nextDepth });
      }
    }
  }

  transitiveDependents.sort((a, b) =>
    a.depth === b.depth ? a.file.localeCompare(b.file) : a.depth - b.depth
  );

  const reachedDepth =
    transitiveDependents.length > 0
      ? transitiveDependents[transitiveDependents.length - 1].depth
      : directDependents.length > 0
        ? 1
        : 0;

  return {
    target: targetFile,
    directDependents,
    transitiveDependents,
    totalAffected: directDependents.length + transitiveDependents.length,
    maxDepth: reachedDepth
  };
}
