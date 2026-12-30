import chalk from "chalk";
import { traceDependencyPath } from "../core/tracer.js";
import { resolveProjectFile, runAnalysisWithSpinner } from "./common.js";

export interface TraceCommandOptions {
  project?: string;
  reverse?: boolean;
}

export async function runTraceCommand(
  fromArg: string,
  toArg: string,
  options: TraceCommandOptions = {}
): Promise<void> {
  const projectPath = options.project ?? ".";
  const result = await runAnalysisWithSpinner(projectPath);

  const fromFile = resolveProjectFile(result, fromArg);
  const toFile = resolveProjectFile(result, toArg);
  const direction = options.reverse ? "reverse" : "forward";

  const trace = traceDependencyPath(result.graph, fromFile, toFile, direction);

  console.log("");
  console.log(chalk.bold.cyan("CodeAtlas Dependency Trace"));
  console.log(
    chalk.dim(
      `Direction: ${direction === "forward" ? "imports (from -> to)" : "reverse dependents (from <- to)"}`
    )
  );
  console.log("");

  if (!trace.found) {
    console.log(
      chalk.yellow(
        `No ${direction} dependency path exists between "${fromFile}" and "${toFile}".`
      )
    );
    console.log("");
    return;
  }

  for (let i = 0; i < trace.path.length; i++) {
    const node = trace.path[i];
    const isEndpoint = i === 0 || i === trace.path.length - 1;
    console.log(isEndpoint ? chalk.bold.green(node) : chalk.white(node));
    if (i < trace.path.length - 1) {
      console.log(chalk.dim(direction === "forward" ? "  ↓" : "  ↑"));
    }
  }

  console.log("");
  console.log(
    chalk.dim(`Shortest path length: ${trace.path.length - 1} hop(s)`)
  );
  console.log("");
}
