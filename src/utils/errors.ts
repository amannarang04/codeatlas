export class CodeAtlasError extends Error {
  public readonly exitCode: number;

  constructor(message: string, exitCode = 1) {
    super(message);
    this.name = "CodeAtlasError";
    this.exitCode = exitCode;
  }
}

export function formatErrorMessage(error: unknown): string {
  if (error instanceof CodeAtlasError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
