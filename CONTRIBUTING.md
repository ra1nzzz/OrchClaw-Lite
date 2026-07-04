# Contributing

Thanks for helping shape OrchClaw Lite.

## Scope

This repository should stay easy to run and easy to audit. Contributions should fit at least one of these goals:

- Make the demo easier to understand in the first five minutes.
- Move a stable, well-tested concept from [OrchClaw Core](https://github.com/ra1nzzz/orchclaw) into the public slice.
- Improve safety, tests, documentation, or release readiness.

## Local Checks

```bash
npm test
npm run smoke
npm run verify
# or all at once:
npm run release-gate
```

If you add runtime dependencies, explain why the dependency is needed and why a built-in Node.js API is not enough.

## Pull Request Checklist

- The public demo still starts with `npm start`.
- Tests cover the changed orchestration behavior.
- `npm run release-gate` passes.
- No private data, tokens, local paths, generated databases, or internal deployment assumptions are added.
- README or CHANGELOG changes accompany user-visible behavior changes.
