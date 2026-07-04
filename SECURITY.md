# Security Policy

## Supported Scope

The supported scope is this repository:

- `src/core.js`
- `src/protocol.js`
- `src/task-state-machine.js`
- `src/server.js`
- `public/index.html`
- `test/core.test.js`
- `scripts/server-smoke.js`
- `scripts/verify-release-gate.js`

The full [OrchClaw Core](https://github.com/ra1nzzz/orchclaw) deployment, private adapters, runtime data, and operator-specific configuration are outside this minimal public edition.

## Reporting a Vulnerability

Please report vulnerabilities privately via [GitHub Security Advisories](https://github.com/ra1nzzz/OrchClaw-Lite/security/advisories/new) or repository issues marked sensitive. Include:

- A short description of the issue.
- Steps to reproduce from a clean checkout.
- Expected and actual behavior.
- Any suggested fix or mitigation.

Do not include secrets, private logs, production data, or third-party credentials in reports.

## Baseline Expectations

- The demo must run without secrets or private service accounts.
- The repository must not include generated databases, `.env` files, or logs.
- Any new dependency must be justified in the pull request description.
- Security-sensitive behavior should have a deterministic local test when practical.
