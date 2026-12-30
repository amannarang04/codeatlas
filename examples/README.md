# CodeAtlas Examples

This directory contains a runnable sample project (`basic-ts-app/`) for trying out CodeAtlas commands.

## Try It Locally

From the `codeatlas` repository root (after `npm run build`):

```bash
# Map the example project
node dist/cli.js map examples/basic-ts-app

# Inspect a service module
node dist/cli.js inspect src/services/userService.ts --project examples/basic-ts-app

# Analyze potential impact of changing the logger
node dist/cli.js impact src/utils/logger.ts --project examples/basic-ts-app

# Trace the shortest path from entry point to logger
node dist/cli.js trace src/index.ts src/utils/logger.ts --project examples/basic-ts-app

# Export a Mermaid diagram
node dist/cli.js export examples/basic-ts-app --format mermaid
```
