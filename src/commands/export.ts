import chalk from "chalk";
import fs from "node:fs";
import path from "node:path";
import { exportToDot, exportToJson, exportToMermaid } from "../core/exporter.js";
import { CodeAtlasError } from "../utils/errors.js";
import { runAnalysisWithSpinner } from "./common.js";

export interface ExportCommandOptions {
  format: string;
  output?: string;
}

export async function runExportCommand(
  projectPath: string,
  options: ExportCommandOptions
): Promise<void> {
  const format = options.format.toLowerCase();
  const exporter = new Map([
    ["json", exportToJson],
    ["mermaid", exportToMermaid],
    ["dot", exportToDot]
  ]).get(format);
  if (!exporter) {
    throw new CodeAtlasError(
      `Unsupported export format "${options.format}". Use "json", "mermaid" or "dot".`
    );
  }

  const writingToStdout = !options.output;
  const result = await runAnalysisWithSpinner(projectPath, writingToStdout);

  let content = exporter(result);

  if (options.output) {
    const outputPath = path.resolve(options.output);
    if (format === "mermaid" && outputPath.toLowerCase().endsWith(".md")) {
      content = `\`\`\`mermaid\n${content.trimEnd()}\n\`\`\`\n`;
    }

    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, content, "utf8");
    console.log(
      chalk.green(`Exported ${format} dependency graph to ${options.output}`)
    );
    return;
  }

  process.stdout.write(content);
}
