import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseImports } from "../src/core/parser.js";
import { loadTsPathConfig, resolveDependencies } from "../src/core/resolver.js";
import { scanProject } from "../src/core/scanner.js";
import { CodeAtlasError } from "../src/utils/errors.js";
import {
  isWithinDirectory,
  normalizeUserFilePath,
  toPosixPath
} from "../src/utils/paths.js";

const SAMPLE_APP = path.resolve(__dirname, "fixtures/sample-app");

describe("scanner, parser, and resolver", () => {
  it("scans JS/TS files and ignores node_modules and dist", async () => {
    const files = await scanProject(SAMPLE_APP);
    expect(files).toEqual([
      "src/barrel.ts",
      "src/broken.ts",
      "src/index.ts",
      "src/isolated.ts",
      "src/shared/helper.ts",
      "src/shared/math.cjs",
      "src/side-effect.ts",
      "src/utils/index.ts"
    ]);
    expect(files.some((f) => f.includes("node_modules"))).toBe(false);
    expect(files.some((f) => f.includes("dist"))).toBe(false);
  });

  it("throws CodeAtlasError for non-existent project directory", async () => {
    await expect(
      scanProject(path.join(SAMPLE_APP, "non-existent-dir"))
    ).rejects.toThrow(CodeAtlasError);
  });

  it("extracts static, re-export, dynamic, and CommonJS imports via TypeScript AST", () => {
    const indexImports = parseImports(
      path.join(SAMPLE_APP, "src/index.ts"),
      "src/index.ts"
    );
    expect(indexImports.map((i) => [i.specifier, i.kind])).toEqual([
      ["@shared/helper", "static-import"],
      ["./utils", "static-import"],
      ["./side-effect.js", "static-import"],
      ["chalk", "static-import"],
      ["./barrel.js", "dynamic-import"]
    ]);

    const barrelImports = parseImports(
      path.join(SAMPLE_APP, "src/barrel.ts"),
      "src/barrel.ts"
    );
    expect(barrelImports.map((i) => [i.specifier, i.kind])).toEqual([
      ["./shared/helper.js", "re-export"],
      ["./utils/index.js", "re-export"]
    ]);

    const helperImports = parseImports(
      path.join(SAMPLE_APP, "src/shared/helper.ts"),
      "src/shared/helper.ts"
    );
    expect(helperImports.map((i) => [i.specifier, i.kind])).toEqual([
      ["node:path", "static-import"],
      ["./math.cjs", "commonjs-require"]
    ]);
  });

  it("resolves local extensions, index files, tsconfig aliases, externals, and unresolved imports", () => {
    const tsConfig = loadTsPathConfig(SAMPLE_APP);
    expect(tsConfig).not.toBeNull();

    const raw = [
      ...parseImports(path.join(SAMPLE_APP, "src/index.ts"), "src/index.ts"),
      ...parseImports(
        path.join(SAMPLE_APP, "src/shared/helper.ts"),
        "src/shared/helper.ts"
      ),
      ...parseImports(path.join(SAMPLE_APP, "src/broken.ts"), "src/broken.ts")
    ];

    const resolved = resolveDependencies(raw, SAMPLE_APP, tsConfig);
    const bySpecifier = new Map(resolved.map((d) => [d.specifier, d]));

    expect(bySpecifier.get("@shared/helper")).toMatchObject({
      type: "local",
      resolved: true,
      to: "src/shared/helper.ts"
    });
    expect(bySpecifier.get("./utils")).toMatchObject({
      type: "local",
      resolved: true,
      to: "src/utils/index.ts"
    });
    expect(bySpecifier.get("./side-effect.js")).toMatchObject({
      type: "local",
      resolved: true,
      to: "src/side-effect.ts"
    });
    expect(bySpecifier.get("./barrel.js")).toMatchObject({
      type: "local",
      resolved: true,
      to: "src/barrel.ts"
    });
    expect(bySpecifier.get("./math.cjs")).toMatchObject({
      type: "local",
      resolved: true,
      to: "src/shared/math.cjs"
    });
    expect(bySpecifier.get("chalk")).toMatchObject({
      type: "external",
      resolved: true,
      to: "chalk"
    });
    expect(bySpecifier.get("node:path")).toMatchObject({
      type: "external",
      resolved: true,
      to: "node:path"
    });

    expect(bySpecifier.get("./does-not-exist.js")).toMatchObject({
      type: "unresolved",
      resolved: false
    });
    expect(bySpecifier.get("~/unconfigured-alias")).toMatchObject({
      type: "unresolved",
      resolved: false
    });
    expect(bySpecifier.get("../../../outside-root")).toMatchObject({
      type: "unresolved",
      resolved: false,
      reason: "Resolved path escapes project root"
    });
  });

  it("handles Windows and POSIX path normalization safely", () => {
    expect(toPosixPath("src\\core\\scanner.ts")).toBe("src/core/scanner.ts");
    expect(isWithinDirectory(SAMPLE_APP, path.join(SAMPLE_APP, "src/index.ts"))).toBe(
      true
    );
    expect(isWithinDirectory(SAMPLE_APP, path.resolve(SAMPLE_APP, ".."))).toBe(
      false
    );
    expect(normalizeUserFilePath(SAMPLE_APP, "src\\index.ts")).toBe(
      "src/index.ts"
    );
    expect(normalizeUserFilePath(SAMPLE_APP, "../outside.ts")).toBeNull();
  });
});
