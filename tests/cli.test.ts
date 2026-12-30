import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const CLI_PATH = path.resolve(__dirname, "../dist/cli.js");
const SAMPLE_APP = path.resolve(__dirname, "fixtures/sample-app");

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

async function runCli(
  args: string[],
  cwd = SAMPLE_APP
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [CLI_PATH, ...args],
      { cwd }
    );
    return { code: 0, stdout, stderr };
  } catch (error) {
    const err = error as {
      code?: number;
      stdout?: string;
      stderr?: string;
    };
    return {
      code: typeof err.code === "number" ? err.code : 1,
      stdout: err.stdout ?? "",
      stderr: err.stderr ?? ""
    };
  }
}

describe("CLI integration", () => {
  it("prints help and version with exit code 0", async () => {
    const help = await runCli(["--help"]);
    expect(help.code).toBe(0);
    expect(help.stdout).toContain("Usage: codeatlas");
    expect(help.stdout).toContain("impact");

    const ver = await runCli(["--version"]);
    expect(ver.code).toBe(0);
    expect(ver.stdout.trim()).toBe("0.1.0");
  });

  it("runs map, inspect, impact, trace, and stats on sample-app", async () => {
    const mapRes = await runCli(["map", "."]);
    expect(mapRes.code).toBe(0);
    expect(mapRes.stdout).toContain("Files discovered:");
    expect(mapRes.stdout).toContain("Circular dependencies:");

    const inspectRes = await runCli(["inspect", "src/shared/helper.ts"]);
    expect(inspectRes.code).toBe(0);
    expect(inspectRes.stdout).toContain("File: src/shared/helper.ts");
    expect(inspectRes.stdout).toContain("src/barrel.ts");

    const impactRes = await runCli(["impact", "src/shared/math.cjs"]);
    expect(impactRes.code).toBe(0);
    expect(impactRes.stdout).toContain("Total potentially affected files: 3");

    const traceRes = await runCli([
      "trace",
      "src/index.ts",
      "src/shared/math.cjs"
    ]);
    expect(traceRes.code).toBe(0);
    expect(traceRes.stdout).toContain("Shortest path length: 2 hop(s)");

    const statsRes = await runCli(["stats", "."]);
    expect(statsRes.code).toBe(0);
    expect(statsRes.stdout).toContain("Total files:");
  });

  it("exports json and mermaid to stdout and files", async () => {
    const jsonRes = await runCli(["export", "--format", "json"]);
    expect(jsonRes.code).toBe(0);
    const parsed = JSON.parse(jsonRes.stdout) as {
      project: { root: string };
      files: string[];
    };
    expect(parsed.project.root).toBe(".");
    expect(parsed.files).toContain("src/index.ts");

    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "codeatlas-cli-out-"));
    tempDirs.push(outDir);
    const outFile = path.join(outDir, "graph.md");

    const mermaidRes = await runCli([
      "export",
      "--format",
      "mermaid",
      "--output",
      outFile
    ]);
    expect(mermaidRes.code).toBe(0);
    const written = fs.readFileSync(outFile, "utf8");
    expect(written.startsWith("```mermaid\nflowchart TD\n")).toBe(true);
  });

  it("returns non-zero exit codes on invalid paths, traversal, and bad formats", async () => {
    const badDir = await runCli(["map", "./does-not-exist"]);
    expect(badDir.code).toBe(1);
    expect(badDir.stderr).toContain("Project path does not exist");

    const traversal = await runCli(["inspect", "../outside.ts"]);
    expect(traversal.code).toBe(1);
    expect(traversal.stderr).toContain("outside the project root");

    const badFormat = await runCli(["export", "--format", "xml"]);
    expect(badFormat.code).toBe(1);
    expect(badFormat.stderr).toContain("Unsupported export format");
  });
});
