import ora from "ora";
import path from "node:path";
import { analyzeProject } from "../core/analyzer.js";
import type { AnalysisResult } from "../types/index.js";
import { CodeAtlasError } from "../utils/errors.js";
import { normalizeUserFilePath } from "../utils/paths.js";

export async function runAnalysisWithSpinner(
  projectPath: string,
  silent = false
): Promise<AnalysisResult> {
  if (silent) {
    return analyzeProject(projectPath);
  }

  const spinner = ora({
    text: `Analyzing ${path.resolve(projectPath)}...`,
    stream: process.stderr
  }).start();

  try {
    const result = await analyzeProject(projectPath);
    spinner.succeed("Analysis complete");
    return result;
  } catch (error) {
    spinner.fail("Analysis failed");
    throw error;
  }
}

export function resolveProjectFile(
  result: AnalysisResult,
  fileArg: string
): string {
  const normalized = normalizeUserFilePath(result.projectRoot, fileArg);
  if (normalized === null) {
    throw new CodeAtlasError(
      `File path is outside the project root: ${fileArg}`
    );
  }

  if (!result.files.includes(normalized)) {
    throw new CodeAtlasError(
      `File not found in scanned project: ${normalized}`
    );
  }

  return normalized;
}
