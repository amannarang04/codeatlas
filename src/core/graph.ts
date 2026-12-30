import type {
  CycleDetectionResult,
  DependencyEdge,
  DependencyGraph,
  ImportKind,
  ResolvedDependency
} from "../types/index.js";

/**
 * Builds a deterministic, deduplicated dependency graph from scanned files
 * and resolved local dependencies.
 */
export function buildGraph(
  files: string[],
  dependencies: ResolvedDependency[]
): DependencyGraph {
  const nodeSet = new Set<string>(files);
  const outgoingSets = new Map<string, Set<string>>();
  const incomingSets = new Map<string, Set<string>>();
  const edgeKinds = new Map<string, Set<ImportKind>>();

  const ensureNode = (node: string): void => {
    nodeSet.add(node);
    if (!outgoingSets.has(node)) {
      outgoingSets.set(node, new Set<string>());
    }
    if (!incomingSets.has(node)) {
      incomingSets.set(node, new Set<string>());
    }
  };

  for (const file of files) {
    ensureNode(file);
  }

  for (const dep of dependencies) {
    if (dep.type !== "local" || !dep.resolved) {
      continue;
    }

    // Only connect nodes that belong to the scanned project files
    if (!nodeSet.has(dep.from) || !nodeSet.has(dep.to)) {
      continue;
    }

    outgoingSets.get(dep.from)!.add(dep.to);
    incomingSets.get(dep.to)!.add(dep.from);

    const edgeKey = `${dep.from}\0${dep.to}`;
    let kinds = edgeKinds.get(edgeKey);
    if (!kinds) {
      kinds = new Set<ImportKind>();
      edgeKinds.set(edgeKey, kinds);
    }
    kinds.add(dep.kind);
  }

  const nodes = Array.from(nodeSet).sort();
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  const isolated: string[] = [];

  for (const node of nodes) {
    const outList = Array.from(outgoingSets.get(node) ?? []).sort();
    const inList = Array.from(incomingSets.get(node) ?? []).sort();
    outgoing.set(node, outList);
    incoming.set(node, inList);

    if (outList.length === 0 && inList.length === 0) {
      isolated.push(node);
    }
  }

  const edges: DependencyEdge[] = [];
  for (const [edgeKey, kinds] of edgeKinds.entries()) {
    const sepIndex = edgeKey.indexOf("\0");
    const from = edgeKey.slice(0, sepIndex);
    const to = edgeKey.slice(sepIndex + 1);
    edges.push({
      from,
      to,
      kinds: Array.from(kinds).sort()
    });
  }

  edges.sort((a, b) =>
    a.from === b.from ? a.to.localeCompare(b.to) : a.from.localeCompare(b.from)
  );

  return {
    nodes,
    edges,
    outgoing,
    incoming,
    isolated
  };
}

/**
 * Detects elementary cycles in the dependency graph using Johnson's algorithm.
 * Each cycle is returned as [start, ..., start] with the lexicographically
 * smallest node first, avoiding duplicate cycle reports across rotations.
 */
export function detectCycles(
  graph: DependencyGraph,
  maxCycles = 500
): CycleDetectionResult {
  const nodes = [...graph.nodes].sort();
  const nodeIndex = new Map<string, number>();
  nodes.forEach((node, idx) => nodeIndex.set(node, idx));

  const n = nodes.length;
  const cycles: string[][] = [];

  // Build integer adjacency list for fast traversal
  const adj: number[][] = nodes.map((node) =>
    (graph.outgoing.get(node) ?? [])
      .map((target) => nodeIndex.get(target))
      .filter((idx): idx is number => idx !== undefined)
      .sort((a, b) => a - b)
  );

  let truncated = false;

  for (let s = 0; s < n; s++) {
    if (cycles.length >= maxCycles) {
      truncated = true;
      break;
    }

    // Check for self-loop on s
    if (adj[s].includes(s)) {
      cycles.push([nodes[s], nodes[s]]);
      if (cycles.length >= maxCycles) {
        truncated = true;
        break;
      }
    }

    // Find SCCs in subgraph induced by {s, s+1, ..., n-1}
    const sccNodes = findSccContainingStart(s, n, adj);
    if (sccNodes.size <= 1) {
      continue;
    }

    const blocked = new Set<number>();
    const unblockMap = new Map<number, Set<number>>();
    const stack: number[] = [];

    const unblock = (u: number): void => {
      const queue: number[] = [u];
      while (queue.length > 0) {
        const curr = queue.pop()!;
        if (!blocked.has(curr)) {
          continue;
        }
        blocked.delete(curr);
        const dependents = unblockMap.get(curr);
        if (dependents) {
          for (const w of dependents) {
            if (blocked.has(w)) {
              queue.push(w);
            }
          }
          dependents.clear();
        }
      }
    };

    const circuit = (v: number): boolean => {
      if (cycles.length >= maxCycles) {
        return false;
      }

      let foundCycle = false;
      stack.push(v);
      blocked.add(v);

      for (const w of adj[v]) {
        if (!sccNodes.has(w) || w === v) {
          continue;
        }

        if (w === s) {
          cycles.push([...stack.map((idx) => nodes[idx]), nodes[s]]);
          foundCycle = true;
          if (cycles.length >= maxCycles) {
            truncated = true;
            break;
          }
        } else if (!blocked.has(w)) {
          if (circuit(w)) {
            foundCycle = true;
          }
        }
      }

      if (foundCycle) {
        unblock(v);
      } else {
        for (const w of adj[v]) {
          if (!sccNodes.has(w) || w === v) {
            continue;
          }
          let set = unblockMap.get(w);
          if (!set) {
            set = new Set<number>();
            unblockMap.set(w, set);
          }
          set.add(v);
        }
      }

      stack.pop();
      return foundCycle;
    };

    circuit(s);
  }

  return { cycles, truncated };
}

/**
 * Iterative Tarjan's algorithm restricted to vertices >= startIdx,
 * returning the strongly connected component that contains startIdx.
 */
function findSccContainingStart(
  startIdx: number,
  n: number,
  adj: number[][]
): Set<number> {
  const index = new Int32Array(n).fill(-1);
  const lowlink = new Int32Array(n).fill(-1);
  const onStack = new Uint8Array(n);
  const tarjanStack: number[] = [];
  let currentIndex = 0;

  interface Frame {
    v: number;
    edgePos: number;
  }

  const callStack: Frame[] = [];

  for (let root = startIdx; root < n; root++) {
    if (index[root] !== -1) {
      continue;
    }

    index[root] = currentIndex;
    lowlink[root] = currentIndex;
    currentIndex++;
    tarjanStack.push(root);
    onStack[root] = 1;
    callStack.push({ v: root, edgePos: 0 });

    while (callStack.length > 0) {
      const frame = callStack[callStack.length - 1];
      const v = frame.v;
      const neighbors = adj[v];

      if (frame.edgePos < neighbors.length) {
        const w = neighbors[frame.edgePos];
        frame.edgePos++;

        if (w < startIdx) {
          continue;
        }

        if (index[w] === -1) {
          index[w] = currentIndex;
          lowlink[w] = currentIndex;
          currentIndex++;
          tarjanStack.push(w);
          onStack[w] = 1;
          callStack.push({ v: w, edgePos: 0 });
        } else if (onStack[w]) {
          if (index[w] < lowlink[v]) {
            lowlink[v] = index[w];
          }
        }
      } else {
        callStack.pop();
        if (callStack.length > 0) {
          const parent = callStack[callStack.length - 1].v;
          if (lowlink[v] < lowlink[parent]) {
            lowlink[parent] = lowlink[v];
          }
        }

        if (lowlink[v] === index[v]) {
          const scc = new Set<number>();
          while (true) {
            const w = tarjanStack.pop()!;
            onStack[w] = 0;
            scc.add(w);
            if (w === v) {
              break;
            }
          }
          if (scc.has(startIdx)) {
            return scc;
          }
        }
      }
    }
  }

  return new Set<number>([startIdx]);
}
