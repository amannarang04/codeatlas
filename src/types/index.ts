export type ImportKind =
  | "static-import"
  | "re-export"
  | "dynamic-import"
  | "commonjs-require";

export interface RawImport {
  /** Normalized project-relative POSIX path of the importing file */
  from: string;
  /** Raw module specifier as written in source code */
  specifier: string;
  /** Syntax kind of the import */
  kind: ImportKind;
  /** 1-based line number in the source file */
  line: number;
}

export type DependencyType = "local" | "external" | "unresolved";

export interface ResolvedDependency {
  /** Normalized project-relative POSIX path of the importing file */
  from: string;
  /** Raw module specifier */
  specifier: string;
  /**
   * Normalized target:
   * - For local: project-relative POSIX path (e.g. "src/core/scanner.ts")
   * - For external: package name or node builtin (e.g. "commander", "node:path")
   * - For unresolved: raw specifier
   */
  to: string;
  kind: ImportKind;
  line: number;
  resolved: boolean;
  type: DependencyType;
  /** Human-readable reason when unresolved or unsupported */
  reason?: string;
}

export interface DependencyEdge {
  from: string;
  to: string;
  kinds: ImportKind[];
}

export interface DependencyGraph {
  /** All scanned project-relative file paths */
  nodes: string[];
  /** Unique directed edges between local project files */
  edges: DependencyEdge[];
  /** Adjacency list: file -> set/list of files it imports */
  outgoing: Map<string, string[]>;
  /** Reverse adjacency list: file -> set/list of files that import it */
  incoming: Map<string, string[]>;
  /** Files with neither incoming nor outgoing local dependencies */
  isolated: string[];
}

export interface MissingDependency {
  from: string;
  specifier: string;
  kind: ImportKind;
  line: number;
  reason: string;
}

export interface AnalysisStats {
  totalFiles: number;
  totalDependencies: number;
  localDependencies: number;
  externalDependencies: number;
  unresolvedDependencies: number;
  uniqueExternalPackages: number;
  graphEdges: number;
  isolatedFiles: number;
  cycleCount: number;
  cyclesTruncated: boolean;
  durationMs: number;
}

export interface CycleDetectionResult {
  cycles: string[][];
  truncated: boolean;
}

export interface AnalysisResult {
  projectRoot: string;
  files: string[];
  dependencies: ResolvedDependency[];
  externalPackages: string[];
  missingDependencies: MissingDependency[];
  graph: DependencyGraph;
  cycles: string[][];
  cyclesTruncated: boolean;
  stats: AnalysisStats;
}

export interface TransitiveDependent {
  file: string;
  depth: number;
}

export interface ImpactReport {
  target: string;
  directDependents: string[];
  transitiveDependents: TransitiveDependent[];
  totalAffected: number;
  maxDepth: number;
}

export interface TraceResult {
  from: string;
  to: string;
  direction: "forward" | "reverse";
  found: boolean;
  path: string[];
}
