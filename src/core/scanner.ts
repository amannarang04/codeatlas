import fg from "fast-glob";
import fs from "node:fs";
import path from "node:path";
import { CodeAtlasError } from "../utils/errors.js";
import { toPosixPath } from "../utils/paths.js";

export const DEFAULT_IGNORE_PATTERNS = [
  "**/node_modules/**",
  "**/.git/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/.next/**",
  "**/.nuxt/**",
  "**/.turbo/**",
  "**/.cache/**",
  "**/out/**"
];

export interface ScanOptions {
  ignore?: string[];
}

/**
 * Scans a project directory for JavaScript and TypeScript source files.
 * Returns sorted, normalized project-relative POSIX paths.
 */
export async function scanProject(
  rootPath: string,
  options: ScanOptions = {}
): Promise<string[]> {
  const absolutePath = path.resolve(rootPath);

  if (!fs.existsSync(absolutePath)) {
    throw new CodeAtlasError(`Project path does not exist: ${rootPath}`);
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(absolutePath);
  } catch (error) {
    throw new CodeAtlasError(
      `Unable to access project path "${rootPath}": ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  if (!stat.isDirectory()) {
    throw new CodeAtlasError(`Project path is not a directory: ${rootPath}`);
  }

  const ignore = [...DEFAULT_IGNORE_PATTERNS, ...(options.ignore ?? [])];

  const files = await fg("**/*.{js,jsx,ts,tsx,mjs,cjs}", {
    cwd: absolutePath,
    ignore,
    onlyFiles: true,
    suppressErrors: true,
    followSymbolicLinks: false
  });

  return files.map(toPosixPath).sort();
}
