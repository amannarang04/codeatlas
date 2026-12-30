# Contributing to CodeAtlas

Thank you for your interest in contributing to CodeAtlas!

## Development Workflow

1. Fork the repository and create a branch from `main`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Make your changes in `src/` with strict TypeScript types.
4. Add or update unit/integration tests under `tests/`.
5. Verify build and tests pass before submitting:
   ```bash
   npm run build
   npm test
   ```

## Coding Guidelines

- Keep TypeScript strict (`strict: true`); avoid `any`.
- Use the TypeScript Compiler API for JS/TS parsing rather than regexes.
- Handle Windows and POSIX path separators consistently via `src/utils/paths.ts`.
- Never execute code from scanned repositories.

## Submitting Pull Requests

Please fill out the pull request template and include a clear summary of your changes and test results.
