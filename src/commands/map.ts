import chalk from "chalk";
import { runAnalysisWithSpinner } from "./common.js";

export interface MapCommandOptions {
  verbose?: boolean;
}

export async function runMapCommand(
  projectPath: string,
  options: MapCommandOptions = {}
): Promise<void> {
  const result = await runAnalysisWithSpinner(projectPath);
  const { stats } = result;

  console.log("");
  console.log(chalk.bold.cyan("CodeAtlas Repository Map"));
  console.log(chalk.dim(`Root: ${result.projectRoot}`));
  console.log("");

  console.log(`  Files discovered:     ${chalk.bold(String(stats.totalFiles))}`);
  console.log(`  Dependencies found:   ${chalk.bold(String(stats.totalDependencies))}`);
  console.log(`  Local imports:        ${chalk.green(String(stats.localDependencies))}`);
  console.log(`  External imports:     ${chalk.blue(String(stats.externalDependencies))} (${stats.uniqueExternalPackages} unique packages)`);
  console.log(
    `  Unresolved imports:   ${
      stats.unresolvedDependencies > 0
        ? chalk.yellow(String(stats.unresolvedDependencies))
        : chalk.green("0")
    }`
  );
  const cycleDisplay = stats.cyclesTruncated
    ? `${stats.cycleCount}+ (truncated)`
    : String(stats.cycleCount);
  console.log(
    `  Circular dependencies:${
      stats.cycleCount > 0
        ? chalk.red(` ${cycleDisplay}`)
        : chalk.green(" 0")
    }`
  );
  console.log(`  Analysis duration:    ${chalk.dim(`${stats.durationMs}ms`)}`);

  if (result.cycles.length > 0) {
    console.log("");
    console.log(chalk.bold.red("Circular Dependencies:"));
    const preview = result.cycles.slice(0, 10);
    for (const cycle of preview) {
      console.log(`  ${chalk.red("•")} ${cycle.join(" -> ")}`);
    }
    if (result.cycles.length > preview.length) {
      console.log(
        chalk.dim(
          `  ... and ${result.cycles.length - preview.length}${result.cyclesTruncated ? "+" : ""} more`
        )
      );
    }
  }

  if (result.missingDependencies.length > 0) {
    console.log("");
    console.log(chalk.bold.yellow("Unresolved Imports:"));
    const preview = options.verbose
      ? result.missingDependencies
      : result.missingDependencies.slice(0, 10);
    for (const missing of preview) {
      console.log(
        `  ${chalk.yellow("•")} ${missing.from}:${missing.line} -> ${missing.specifier} ${chalk.dim(`(${missing.reason})`)}`
      );
    }
    if (!options.verbose && result.missingDependencies.length > preview.length) {
      console.log(
        chalk.dim(
          `  ... and ${result.missingDependencies.length - preview.length} more (use --verbose to show all)`
        )
      );
    }
  }

  if (options.verbose && result.graph.edges.length > 0) {
    console.log("");
    console.log(chalk.bold("Local Dependency Edges:"));
    for (const edge of result.graph.edges) {
      console.log(`  ${edge.from} ${chalk.dim("->")} ${edge.to}`);
    }
  }

  console.log("");
}
