# Changelog

## 0.1.0 — 2026-07-04

### Added

- OrchClaw Lite branding (`orchclaw-lite` package name)
- Six-state task lifecycle: pending → in_progress → submitted → reviewing → completed / returned
- Scripted Leader / Builder / Reviewer messages and review cards
- Dynamic closeout report with review summary and reusable experience section
- Task APIs: `POST /api/tasks/:id/submit`, `/review`, `/resubmit`
- Runtime protocol validation on `POST /api/messages` when `type` is present
- Expanded smoke test covering return-and-resubmit flow

### Changed

- Demo title and UI updated to OrchClaw Lite
- Initial state includes agent introductions and Leader task breakdown
- Health endpoint returns `name: orchclaw-lite`

### Removed

- `POST /api/tasks/:id/complete` (replaced by submit/review flow)
