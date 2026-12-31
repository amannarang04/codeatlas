#!/usr/bin/env node

import chalk from "chalk";
import { Command, InvalidArgumentError } from "commander";
import { runExportCommand } from "./commands/export.js";
import { runImpactCommand } from "./commands/impact.js";
import { runInspectCommand } from "./commands/inspect.js";
import { runMapCommand } from "./commands/map.js";
import { runStatsCommand } from "./commands/stats.js";
import { runTraceCommand } from "./commands/trace.js";
import { CodeAtlasError, formatErrorMessage } from "./utils/errors.js";

const program = new Command();

function parseImpactDepth(value: string): number {
  const depth = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(depth)) {
    throw new InvalidArgumentError("Depth must be a non-negative safe integer");
  }
  return depth;
}

function handleCommandError(error: unknown): never {
  const message = formatErrorMessage(error);
  console.error(chalk.red(`\nError: ${message}\n`));
  const exitCode = error instanceof CodeAtlasError ? error.exitCode : 1;
  process.exit(exitCode);
}

program
  .name("codeatlas")
  .description("Local-first codebase intelligence and dependency analysis CLI")
  .version("0.1.0")
  .addHelpText(
    "after",
    `
Examples:
  $ codeatlas map .
  $ codeatlas inspect src/core/scanner.ts
  $ codeatlas impact src/core/scanner.ts
  $ codeatlas trace src/cli.ts src/core/scanner.ts
  $ codeatlas export --format mermaid --output dependency-graph.md
  $ codeatlas export --format json
  $ codeatlas stats .
`
  );

program
  .command("map")
  .description("Scan a repository and summarize its dependency graph")
  .argument("[path]", "Project directory", ".")
  .option("-v, --verbose", "Show all local dependency edges and unresolved imports")
  .action(async (projectPath: string, options: { verbose?: boolean }) => {
    try {
      await runMapCommand(projectPath, options);
    } catch (error) {
      handleCommandError(error);
    }
  });

program
  .command("inspect")
  .description("Inspect a single file's imports, dependents, and cycles")
  .argument("<file>", "Target file path relative to project root")
  .option("-p, --project <path>", "Project directory", ".")
  .action(async (file: string, options: { project?: string }) => {
    try {
      await runInspectCommand(file, options);
    } catch (error) {
      handleCommandError(error);
    }
  });

program
  .command("impact")
  .description("Analyze potential direct and transitive impact of changing a file")
  .argument("<file>", "Target file path relative to project root")
  .option("-p, --project <path>", "Project directory", ".")
  .option("--depth <n>", "Maximum reverse dependency hops (default: unlimited)", parseImpactDepth)
  .action(async (file: string, options: { project?: string; depth?: number }) => {
    try {
      await runImpactCommand(file, options);
    } catch (error) {
      handleCommandError(error);
    }
  });

program
  .command("trace")
  .description("Find the shortest dependency path between two files")
  .argument("<from>", "Source file path")
  .argument("<to>", "Target file path")
  .option("-p, --project <path>", "Project directory", ".")
  .option("-r, --reverse", "Trace reverse dependents instead of outgoing imports")
  .action(
    async (
      from: string,
      to: string,
      options: { project?: string; reverse?: boolean }
    ) => {
      try {
        await runTraceCommand(from, to, options);
      } catch (error) {
        handleCommandError(error);
      }
    }
  );

program
  .command("export")
  .description("Export the dependency graph as Mermaid or JSON")
  .argument("[path]", "Project directory", ".")
  .requiredOption("-f, --format <type>", "Output format (mermaid or json)")
  .option("-o, --output <file>", "Write output to a file instead of stdout")
  .action(
    async (
      projectPath: string,
      options: { format: string; output?: string }
    ) => {
      try {
        await runExportCommand(projectPath, options);
      } catch (error) {
        handleCommandError(error);
      }
    }
  );

program
  .command("stats")
  .description("Display key codebase dependency statistics")
  .argument("[path]", "Project directory", ".")
  .action(async (projectPath: string) => {
    try {
      await runStatsCommand(projectPath);
    } catch (error) {
      handleCommandError(error);
    }
  });

program.parse();
