import type { DependencyGraph, TraceResult } from "../types/index.js";
import { CodeAtlasError } from "../utils/errors.js";

/**
 * Finds the shortest dependency path between two files using BFS.
 * Supports forward (imports) and reverse (imported-by) traversal.
 */
export function traceDependencyPath(
  graph: DependencyGraph,
  fromFile: string,
  toFile: string,
  direction: "forward" | "reverse" = "forward"
): TraceResult {
  if (!graph.outgoing.has(fromFile)) {
    throw new CodeAtlasError(
      `Source file is not part of the scanned project: ${fromFile}`
    );
  }

  if (!graph.outgoing.has(toFile)) {
    throw new CodeAtlasError(
      `Target file is not part of the scanned project: ${toFile}`
    );
  }

  if (fromFile === toFile) {
    return {
      from: fromFile,
      to: toFile,
      direction,
      found: true,
      path: [fromFile]
    };
  }

  const adjacency = direction === "forward" ? graph.outgoing : graph.incoming;
  const visited = new Set<string>([fromFile]);
  const parent = new Map<string, string>();
  const queue: string[] = [fromFile];

  let found = false;

  while (queue.length > 0) {
    const current = queue.shift()!;
    const neighbors = adjacency.get(current) ?? [];

    for (const next of neighbors) {
      if (visited.has(next)) {
        continue;
      }

      visited.add(next);
      parent.set(next, current);

      if (next === toFile) {
        found = true;
        break;
      }

      queue.push(next);
    }

    if (found) {
      break;
    }
  }

  if (!found) {
    return {
      from: fromFile,
      to: toFile,
      direction,
      found: false,
      path: []
    };
  }

  const path: string[] = [];
  let cursor: string | undefined = toFile;
  while (cursor !== undefined) {
    path.push(cursor);
    cursor = parent.get(cursor);
  }
  path.reverse();

  return {
    from: fromFile,
    to: toFile,
    direction,
    found: true,
    path
  };
}
