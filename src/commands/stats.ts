import chalk from "chalk";
import { runAnalysisWithSpinner } from "./common.js";

export async function runStatsCommand(projectPath: string): Promise<void> {
  const result = await runAnalysisWithSpinner(projectPath);
  const { stats, graph, externalPackages } = result;

  const mostImported = graph.nodes
    .map((file) => ({
      file,
      count: (graph.incoming.get(file) ?? []).length
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) =>
      b.count === a.count ? a.file.localeCompare(b.file) : b.count - a.count
    )
    .slice(0, 5);

  const noDependencies = graph.nodes.filter(
    (file) => (graph.outgoing.get(file) ?? []).length === 0
  );

  console.log("");
  console.log(chalk.bold.cyan("CodeAtlas Project Statistics"));
  console.log(chalk.dim(`Root: ${result.projectRoot}`));
  console.log("");

  console.log(`  Total files:             ${chalk.bold(String(stats.totalFiles))}`);
  console.log(`  Total edges:             ${chalk.bold(String(stats.graphEdges))}`);
  console.log(`  External packages:       ${chalk.blue(String(stats.uniqueExternalPackages))}`);
  const cycleDisplay = stats.cyclesTruncated
    ? `${stats.cycleCount}+ (truncated)`
    : String(stats.cycleCount);
  console.log(
    `  Circular dependencies:   ${
      stats.cycleCount > 0
        ? chalk.red(cycleDisplay)
        : chalk.green("0")
    }`
  );
  console.log(`  Files with no imports:   ${chalk.bold(String(noDependencies.length))}`);
  console.log(`  Isolated files:          ${chalk.bold(String(stats.isolatedFiles))}`);

  console.log("");
  console.log(chalk.bold("Most Imported Files:"));
  if (mostImported.length === 0) {
    console.log(chalk.dim("  None"));
  } else {
    for (const item of mostImported) {
      console.log(`  ${chalk.green(String(item.count).padStart(3))}x  ${item.file}`);
    }
  }

  console.log("");
  console.log(chalk.bold(`Files With No Local Dependencies (${noDependencies.length}):`));
  if (noDependencies.length === 0) {
    console.log(chalk.dim("  None"));
  } else {
    const preview = noDependencies.slice(0, 10);
    for (const file of preview) {
      console.log(`  ${chalk.dim("•")} ${file}`);
    }
    if (noDependencies.length > preview.length) {
      console.log(
        chalk.dim(`  ... and ${noDependencies.length - preview.length} more`)
      );
    }
  }

  if (externalPackages.length > 0) {
    console.log("");
    console.log(chalk.bold(`External Packages (${externalPackages.length}):`));
    console.log(`  ${externalPackages.join(", ")}`);
  }

  console.log("");
}
