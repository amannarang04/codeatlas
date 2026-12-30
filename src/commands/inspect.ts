import chalk from "chalk";
import { resolveProjectFile, runAnalysisWithSpinner } from "./common.js";

export interface InspectCommandOptions {
  project?: string;
}

export async function runInspectCommand(
  fileArg: string,
  options: InspectCommandOptions = {}
): Promise<void> {
  const projectPath = options.project ?? ".";
  const result = await runAnalysisWithSpinner(projectPath);
  const targetFile = resolveProjectFile(result, fileArg);

  const fileDeps = result.dependencies.filter((d) => d.from === targetFile);
  const localImports = fileDeps.filter((d) => d.type === "local");
  const externalImports = fileDeps.filter((d) => d.type === "external");
  const unresolvedImports = fileDeps.filter((d) => d.type === "unresolved");

  const dependents = result.graph.incoming.get(targetFile) ?? [];
  const participatingCycles = result.cycles.filter((cycle) =>
    cycle.includes(targetFile)
  );

  console.log("");
  console.log(chalk.bold.cyan("CodeAtlas File Inspection"));
  console.log(`  File: ${chalk.bold(targetFile)}`);
  console.log(
    `  In circular dependency: ${
      participatingCycles.length > 0
        ? chalk.red(`Yes (${participatingCycles.length})`)
        : chalk.green("No")
    }`
  );

  console.log("");
  console.log(chalk.bold(`Imports (${fileDeps.length}):`));
  if (fileDeps.length === 0) {
    console.log(chalk.dim("  None"));
  } else {
    for (const dep of localImports) {
      console.log(`  ${chalk.green("[local]")}      ${dep.to} ${chalk.dim(`(line ${dep.line}, ${dep.kind})`)}`);
    }
    for (const dep of externalImports) {
      console.log(`  ${chalk.blue("[external]")}   ${dep.specifier} ${chalk.dim(`(line ${dep.line}, ${dep.kind})`)}`);
    }
    for (const dep of unresolvedImports) {
      console.log(`  ${chalk.yellow("[unresolved]")} ${dep.specifier} ${chalk.dim(`(line ${dep.line}: ${dep.reason ?? "not found"})`)}`);
    }
  }

  console.log("");
  console.log(chalk.bold(`Dependents (${dependents.length}):`));
  if (dependents.length === 0) {
    console.log(chalk.dim("  None"));
  } else {
    for (const dep of dependents) {
      console.log(`  ${chalk.cyan("•")} ${dep}`);
    }
  }

  if (participatingCycles.length > 0) {
    console.log("");
    console.log(chalk.bold.red("Participating Cycles:"));
    for (const cycle of participatingCycles) {
      console.log(`  ${chalk.red("•")} ${cycle.join(" -> ")}`);
    }
  }

  console.log("");
}
