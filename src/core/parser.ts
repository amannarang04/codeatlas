import fs from "node:fs";
import * as ts from "typescript";
import type { RawImport } from "../types/index.js";
import { toPosixPath } from "../utils/paths.js";

/**
 * Parses a JS/TS source file using the TypeScript Compiler API and extracts:
 * - Static ES module imports (named, default, namespace, side-effect)
 * - Re-exports (export ... from "...")
 * - Dynamic imports (import("..."))
 * - CommonJS require("...") calls
 * - TypeScript import-equals require("...") declarations
 */
export function parseImports(
  absoluteFilePath: string,
  relativeFilePath?: string
): RawImport[] {
  let sourceCode: string;
  try {
    sourceCode = fs.readFileSync(absoluteFilePath, "utf8");
  } catch {
    // Gracefully skip unreadable files without crashing the entire scan.
    return [];
  }

  const fromPath = relativeFilePath ?? toPosixPath(absoluteFilePath);

  const sourceFile = ts.createSourceFile(
    absoluteFilePath,
    sourceCode,
    ts.ScriptTarget.Latest,
    true
  );

  const imports: RawImport[] = [];

  const getLine = (node: ts.Node): number => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(
      node.getStart(sourceFile)
    );
    return line + 1;
  };

  function visit(node: ts.Node): void {
    // 1. Static ES import: import x from "mod"; import "mod";
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      imports.push({
        from: fromPath,
        specifier: node.moduleSpecifier.text,
        kind: "static-import",
        line: getLine(node)
      });
    }
    // 2. Re-export: export { a } from "mod"; export * from "mod";
    else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      imports.push({
        from: fromPath,
        specifier: node.moduleSpecifier.text,
        kind: "re-export",
        line: getLine(node)
      });
    }
    // 3. TypeScript import = require("mod")
    else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      imports.push({
        from: fromPath,
        specifier: node.moduleReference.expression.text,
        kind: "commonjs-require",
        line: getLine(node)
      });
    }
    // 4. Call expressions: import("mod") and require("mod")
    else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const firstArg = node.arguments[0];

      if (
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        ts.isStringLiteralLike(firstArg)
      ) {
        imports.push({
          from: fromPath,
          specifier: firstArg.text,
          kind: "dynamic-import",
          line: getLine(node)
        });
      } else if (
        ts.isIdentifier(node.expression) &&
        node.expression.text === "require" &&
        ts.isStringLiteralLike(firstArg)
      ) {
        imports.push({
          from: fromPath,
          specifier: firstArg.text,
          kind: "commonjs-require",
          line: getLine(node)
        });
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return imports;
}
