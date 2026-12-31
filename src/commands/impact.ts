import chalk from "chalk";
import { analyzeImpact } from "../core/impact.js";
import { resolveProjectFile, runAnalysisWithSpinner } from "./common.js";

export interface ImpactCommandOptions {
  project?: string;
  depth?: number;
}

export async function runImpactCommand(
  fileArg: string,
  options: ImpactCommandOptions = {}
): Promise<void> {
  const projectPath = options.project ?? ".";
  const result = await runAnalysisWithSpinner(projectPath);
  const targetFile = resolveProjectFile(result, fileArg);
  const report = analyzeImpact(result.graph, targetFile, options.depth);

  console.log("");
  console.log(chalk.bold.cyan("CodeAtlas Impact Analysis"));
  console.log("");
  console.log(`Target: ${chalk.bold(report.target)}`);

  console.log("");
  console.log(chalk.bold("Direct dependents:"));
  if (report.directDependents.length === 0) {
    console.log(chalk.dim("  None"));
  } else {
    for (const dep of report.directDependents) {
      console.log(`  ${chalk.green(dep)}`);
    }
  }

  console.log("");
  console.log(chalk.bold("Transitive dependents:"));
  if (report.transitiveDependents.length === 0) {
    console.log(chalk.dim("  None"));
  } else {
    for (const dep of report.transitiveDependents) {
      console.log(`  ${chalk.yellow(dep.file)} ${chalk.dim(`(depth ${dep.depth})`)}`);
    }
  }

  console.log("");
  console.log(
    `Total potentially affected files: ${chalk.bold(String(report.totalAffected))}`
  );
  if (report.maxDepth > 0) {
    console.log(`Maximum dependency depth:       ${chalk.bold(String(report.maxDepth))}`);
  }
  console.log(
    chalk.dim(
      "Note: Impact reflects static/dynamic import reachability, not guaranteed runtime breakage."
    )
  );
  console.log("");
}
