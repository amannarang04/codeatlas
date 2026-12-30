import fs from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import * as ts from "typescript";
import type { RawImport, ResolvedDependency } from "../types/index.js";
import { isWithinDirectory, toRelativePosixPath } from "../utils/paths.js";

const SOURCE_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs"
];

const SOURCE_EXTENSION_SET = new Set(SOURCE_EXTENSIONS);

/**
 * Maps ESM-style runtime extensions back to TypeScript/JavaScript source extensions.
 * For example, `./scanner.js` in TS ESM often refers to `./scanner.ts`.
 */
const ESM_EXTENSION_MAP: Record<string, string[]> = {
  ".js": [".ts", ".tsx", ".mts", ".cts"],
  ".jsx": [".tsx", ".ts"],
  ".mjs": [".mts", ".ts"],
  ".cjs": [".cts", ".ts"]
};

const BUILTIN_SET = new Set<string>([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`)
]);

export interface TsPathConfig {
  baseUrl?: string;
  pathsBasePath: string;
  paths: Record<string, string[]>;
}

/**
 * Loads compilerOptions.baseUrl and compilerOptions.paths from a specific
 * tsconfig.json file without scanning the project or executing any project code.
 */
export function loadTsPathConfigFromFile(tsconfigPath: string): TsPathConfig | null {
  if (!fs.existsSync(tsconfigPath)) {
    return null;
  }

  const configResult = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
  if (configResult.error || !configResult.config) {
    return null;
  }

  const tsconfigDir = path.dirname(tsconfigPath);
  const parseHost: ts.ParseConfigHost = {
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    readDirectory: () => [],
    fileExists: ts.sys.fileExists,
    readFile: ts.sys.readFile
  };

  const parsed = ts.parseJsonConfigFileContent(
    configResult.config,
    parseHost,
    tsconfigDir
  );

  const options = parsed.options;
  const paths = options.paths ?? {};
  const baseUrl = options.baseUrl
    ? path.resolve(tsconfigDir, options.baseUrl)
    : undefined;
  const pathsBasePath = baseUrl ?? tsconfigDir;

  if (!baseUrl && Object.keys(paths).length === 0) {
    return null;
  }

  return {
    baseUrl,
    pathsBasePath,
    paths
  };
}

/**
 * Loads compilerOptions.baseUrl and compilerOptions.paths from <projectRoot>/tsconfig.json.
 */
export function loadTsPathConfig(projectRoot: string): TsPathConfig | null {
  const resolvedRoot = path.resolve(projectRoot);
  return loadTsPathConfigFromFile(path.join(resolvedRoot, "tsconfig.json"));
}

function findNearestTsConfig(
  fromRelPath: string,
  resolvedRoot: string,
  dirToTsconfigCache: Map<string, string | null>,
  tsconfigCache: Map<string, TsPathConfig | null>,
  isFileCached: (p: string) => boolean
): TsPathConfig | null {
  let currentDir = path.dirname(path.resolve(resolvedRoot, fromRelPath));
  const visitedDirs: string[] = [];
  let foundTsconfigPath: string | null = null;

  while (isWithinDirectory(resolvedRoot, currentDir)) {
    if (dirToTsconfigCache.has(currentDir)) {
      foundTsconfigPath = dirToTsconfigCache.get(currentDir) ?? null;
      break;
    }

    visitedDirs.push(currentDir);
    const candidate = path.join(currentDir, "tsconfig.json");
    if (isFileCached(candidate)) {
      foundTsconfigPath = candidate;
      break;
    }

    if (currentDir === resolvedRoot) {
      break;
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      break;
    }
    currentDir = parentDir;
  }

  for (const dir of visitedDirs) {
    dirToTsconfigCache.set(dir, foundTsconfigPath);
  }

  if (!foundTsconfigPath) {
    return null;
  }

  if (!tsconfigCache.has(foundTsconfigPath)) {
    tsconfigCache.set(foundTsconfigPath, loadTsPathConfigFromFile(foundTsconfigPath));
  }

  return tsconfigCache.get(foundTsconfigPath) ?? null;
}

function isSupportedSourceFile(
  filePath: string,
  isFileCached: (p: string) => boolean
): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return SOURCE_EXTENSION_SET.has(ext) && isFileCached(filePath);
}

function resolveFileCandidate(
  basePath: string,
  isFileCached: (p: string) => boolean
): string | null {
  // 1. Exact source file match (only JS/TS extensions, never arbitrary assets)
  if (isSupportedSourceFile(basePath, isFileCached)) {
    return basePath;
  }

  // 2. ESM extension mapping (e.g., ./foo.js -> ./foo.ts)
  const ext = path.extname(basePath).toLowerCase();
  if (ext && ESM_EXTENSION_MAP[ext]) {
    const stem = basePath.slice(0, -ext.length);
    for (const mappedExt of ESM_EXTENSION_MAP[ext]) {
      const candidate = stem + mappedExt;
      if (isFileCached(candidate)) {
        return candidate;
      }
    }
  }

  // 3. Append source extensions (e.g., ./foo -> ./foo.ts)
  for (const sourceExt of SOURCE_EXTENSIONS) {
    const candidate = basePath + sourceExt;
    if (isFileCached(candidate)) {
      return candidate;
    }
  }

  // 4. Directory index files (e.g., ./dir -> ./dir/index.ts)
  for (const sourceExt of SOURCE_EXTENSIONS) {
    const candidate = path.join(basePath, `index${sourceExt}`);
    if (isFileCached(candidate)) {
      return candidate;
    }
  }

  return null;
}

function extractPackageName(specifier: string): string {
  if (specifier.startsWith("node:")) {
    return specifier;
  }
  if (specifier.startsWith("@")) {
    const parts = specifier.split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  const slashIndex = specifier.indexOf("/");
  return slashIndex === -1 ? specifier : specifier.slice(0, slashIndex);
}

interface AliasMatchResult {
  matchedPattern: boolean;
  resolvedPath: string | null;
  reason?: string;
}

function tryResolveTsAlias(
  specifier: string,
  tsConfig: TsPathConfig,
  isFileCached: (p: string) => boolean
): AliasMatchResult {
  const entries = Object.entries(tsConfig.paths);

  for (const [pattern, targets] of entries) {
    const starIndex = pattern.indexOf("*");

    // Exact match without wildcard
    if (starIndex === -1) {
      if (pattern === specifier) {
        for (const target of targets) {
          const candidateBase = path.resolve(tsConfig.pathsBasePath, target);
          const resolved = resolveFileCandidate(candidateBase, isFileCached);
          if (resolved) {
            return { matchedPattern: true, resolvedPath: resolved };
          }
        }
        return {
          matchedPattern: true,
          resolvedPath: null,
          reason: `Matched tsconfig path alias "${pattern}", but target file was not found`
        };
      }
      continue;
    }

    // Wildcard match (single *)
    const prefix = pattern.slice(0, starIndex);
    const suffix = pattern.slice(starIndex + 1);

    if (suffix.includes("*")) {
      return {
        matchedPattern: true,
        resolvedPath: null,
        reason: `Unsupported multi-wildcard tsconfig path pattern "${pattern}"`
      };
    }

    if (
      specifier.startsWith(prefix) &&
      specifier.endsWith(suffix) &&
      specifier.length >= prefix.length + suffix.length
    ) {
      const wildcardMatch = specifier.slice(
        prefix.length,
        specifier.length - suffix.length
      );

      for (const target of targets) {
        const targetReplaced = target.replace("*", wildcardMatch);
        const candidateBase = path.resolve(tsConfig.pathsBasePath, targetReplaced);
        const resolved = resolveFileCandidate(candidateBase, isFileCached);
        if (resolved) {
          return { matchedPattern: true, resolvedPath: resolved };
        }
      }

      return {
        matchedPattern: true,
        resolvedPath: null,
        reason: `Matched tsconfig path alias "${pattern}", but target file was not found`
      };
    }
  }

  // Fallback to baseUrl resolution if configured
  if (tsConfig.baseUrl) {
    const candidateBase = path.resolve(tsConfig.baseUrl, specifier);
    const resolved = resolveFileCandidate(candidateBase, isFileCached);
    if (resolved) {
      return { matchedPattern: true, resolvedPath: resolved };
    }
  }

  return { matchedPattern: false, resolvedPath: null };
}

/**
 * Resolves raw imports into local project files, external packages, or unresolved imports.
 * Uses an in-memory stat cache and per-directory nearest tsconfig.json lookup for monorepos.
 */
export function resolveDependencies(
  rawImports: RawImport[],
  projectRoot: string,
  tsConfig?: TsPathConfig | null
): ResolvedDependency[] {
  const resolvedRoot = path.resolve(projectRoot);
  const statCache = new Map<string, boolean>();
  const dirToTsconfigCache = new Map<string, string | null>();
  const tsconfigCache = new Map<string, TsPathConfig | null>();

  const isFileCached = (filePath: string): boolean => {
    const cached = statCache.get(filePath);
    if (cached !== undefined) {
      return cached;
    }
    let exists = false;
    try {
      exists = fs.existsSync(filePath) && fs.statSync(filePath).isFile();
    } catch {
      exists = false;
    }
    statCache.set(filePath, exists);
    return exists;
  };

  return rawImports.map((imp): ResolvedDependency => {
    const { from, specifier, kind, line } = imp;

    // 1. Relative or root-relative local imports
    if (specifier.startsWith(".") || specifier.startsWith("/")) {
      const fromAbsolute = path.resolve(resolvedRoot, from);
      const basePath = specifier.startsWith("/")
        ? path.resolve(resolvedRoot, specifier.slice(1))
        : path.resolve(path.dirname(fromAbsolute), specifier);

      if (!isWithinDirectory(resolvedRoot, basePath)) {
        return {
          from,
          specifier,
          to: specifier,
          kind,
          line,
          resolved: false,
          type: "unresolved",
          reason: "Resolved path escapes project root"
        };
      }

      const resolvedPath = resolveFileCandidate(basePath, isFileCached);
      if (resolvedPath && isWithinDirectory(resolvedRoot, resolvedPath)) {
        return {
          from,
          specifier,
          to: toRelativePosixPath(resolvedRoot, resolvedPath),
          kind,
          line,
          resolved: true,
          type: "local"
        };
      }

      return {
        from,
        specifier,
        to: specifier,
        kind,
        line,
        resolved: false,
        type: "unresolved",
        reason: "Local module file could not be found"
      };
    }

    // 2. Node.js built-in modules
    if (BUILTIN_SET.has(specifier)) {
      return {
        from,
        specifier,
        to: specifier,
        kind,
        line,
        resolved: true,
        type: "external"
      };
    }

    // 3. TypeScript path aliases / baseUrl (nearest tsconfig.json or explicit override)
    const effectiveTsConfig =
      tsConfig !== undefined
        ? tsConfig
        : findNearestTsConfig(
            from,
            resolvedRoot,
            dirToTsconfigCache,
            tsconfigCache,
            isFileCached
          );

    if (effectiveTsConfig) {
      const aliasResult = tryResolveTsAlias(
        specifier,
        effectiveTsConfig,
        isFileCached
      );
      if (aliasResult.matchedPattern) {
        if (
          aliasResult.resolvedPath &&
          isWithinDirectory(resolvedRoot, aliasResult.resolvedPath)
        ) {
          return {
            from,
            specifier,
            to: toRelativePosixPath(resolvedRoot, aliasResult.resolvedPath),
            kind,
            line,
            resolved: true,
            type: "local"
          };
        }

        return {
          from,
          specifier,
          to: specifier,
          kind,
          line,
          resolved: false,
          type: "unresolved",
          reason: aliasResult.reason ?? "Unresolved tsconfig path alias"
        };
      }
    }

    // 4. Common unconfigured alias heuristic (e.g. "@/..." or "~/...")
    if (specifier.startsWith("@/") || specifier.startsWith("~/")) {
      return {
        from,
        specifier,
        to: specifier,
        kind,
        line,
        resolved: false,
        type: "unresolved",
        reason:
          "Path alias prefix detected, but no matching tsconfig.json paths configuration was found"
      };
    }

    // 5. External npm package
    return {
      from,
      specifier,
      to: extractPackageName(specifier),
      kind,
      line,
      resolved: true,
      type: "external"
    };
  });
}
