import fs from "node:fs";
import path from "node:path";
import type { AnalysisResult } from "../types/index.js";

function sanitizeMermaidLabel(label: string): string {
  return label.replace(/"/g, "'");
}

function makeNodeId(index: number, filePath: string): string {
  const slug = filePath
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/^_+|_+$/g, "");
  return `n${index}_${slug || "file"}`;
}

/**
 * Generates a valid Mermaid flowchart (TD) representing the local dependency graph.
 */
export function exportToMermaid(result: AnalysisResult): string {
  const lines: string[] = ["flowchart TD"];
  const idMap = new Map<string, string>();

  result.graph.nodes.forEach((file, index) => {
    const id = makeNodeId(index, file);
    idMap.set(file, id);
    lines.push(`  ${id}["${sanitizeMermaidLabel(file)}"]`);
  });

  if (result.graph.edges.length > 0 && result.graph.nodes.length > 0) {
    lines.push("");
  }

  for (const edge of result.graph.edges) {
    const fromId = idMap.get(edge.from);
    const toId = idMap.get(edge.to);
    if (fromId && toId) {
      lines.push(`  ${fromId} --> ${toId}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

/** Export the local dependency graph as a directed Graphviz graph. */
export function exportToDot(result: AnalysisResult): string {
  const lines = ["digraph dependencies {"];
  const ids = new Map<string, string>();

  result.graph.nodes.forEach((file, index) => {
    const id = makeNodeId(index, file);
    ids.set(file, id);
    lines.push(`  ${id} [label=${JSON.stringify(file)}];`);
  });

  for (const { from, to } of result.graph.edges) {
    const source = ids.get(from);
    const target = ids.get(to);
    if (source && target) {
      lines.push(`  ${source} -> ${target};`);
    }
  }

  lines.push("}");
  return `${lines.join("\n")}\n`;
}

function readProjectName(projectRoot: string): string {
  const pkgPath = path.join(projectRoot, "package.json");
  try {
    if (fs.existsSync(pkgPath)) {
      const raw = fs.readFileSync(pkgPath, "utf8");
      const parsed = JSON.parse(raw) as { name?: unknown };
      if (typeof parsed.name === "string" && parsed.name.trim().length > 0) {
        return parsed.name.trim();
      }
    }
  } catch {
    // Fallback to directory basename
  }
  return path.basename(projectRoot) || "project";
}

/**
 * Generates a stable, machine-readable JSON representation of the analysis result.
 */
export function exportToJson(result: AnalysisResult): string {
  const payload = {
    project: {
      name: readProjectName(result.projectRoot),
      root: "."
    },
    files: result.files,
    edges: result.graph.edges,
    isolatedFiles: result.graph.isolated,
    externalDependencies: result.externalPackages,
    unresolvedImports: result.missingDependencies,
    circularDependencies: result.cycles,
    cyclesTruncated: result.cyclesTruncated,
    stats: result.stats
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
}
