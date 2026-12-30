import path from "node:path";

/**
 * Converts any OS path separators to POSIX forward slashes.
 */
export function toPosixPath(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}

/**
 * Returns a normalized project-relative POSIX path for a target inside projectRoot.
 */
export function toRelativePosixPath(projectRoot: string, targetPath: string): string {
  const rel = path.relative(path.resolve(projectRoot), path.resolve(targetPath));
  return toPosixPath(rel);
}

/**
 * Checks whether targetPath is strictly inside or equal to rootPath.
 * Prevents directory traversal outside the project root.
 */
export function isWithinDirectory(rootPath: string, targetPath: string): boolean {
  const resolvedRoot = path.resolve(rootPath);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);

  if (rel === "") {
    return true;
  }

  return !rel.startsWith("..") && !path.isAbsolute(rel);
}

/**
 * Resolves a user-supplied file argument against projectRoot and returns its
 * normalized project-relative POSIX path, or null if it escapes projectRoot.
 */
export function normalizeUserFilePath(
  projectRoot: string,
  userPath: string
): string | null {
  const resolvedRoot = path.resolve(projectRoot);
  const resolvedTarget = path.resolve(resolvedRoot, userPath);

  if (!isWithinDirectory(resolvedRoot, resolvedTarget)) {
    return null;
  }

  return toRelativePosixPath(resolvedRoot, resolvedTarget);
}
