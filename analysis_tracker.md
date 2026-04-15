# Analysis Tracker

## Plan
- Inspect existing config and sync behavior.
- Implement CLI config manager for unmapped folder detection, new mapping, and remapping.
- Add config save helper and any required API wrappers.
- Wire npm script and document usage.
- Build to validate TypeScript compile.

## Progress
- Inspected sync flow and confirmed target directories are created via recursive mkdir before write.
- Added interactive config manager CLI in `src/config-cli.ts`.
- Added config persistence helper `saveConfig` and optional `allowEmpty` load mode in `src/config.ts`.
- Added Granola folder listing wrapper in `src/granola.ts` for discovery of unmapped folders.
- Added npm script `config` and documented CLI usage in README.
- Verified TypeScript build passes and smoke-tested config CLI launch.
- Investigated missing AI summary issue for a specific meeting and confirmed Granola can surface enhanced notes after the initial sync completes.
- Added state-aware retry logic so recent meetings synced without enhanced notes are retried and backfilled without requiring a change to `updated_at`.
- Identified a second Granola behavior where the visible app summary is present only in exported panel metadata, then added a fallback to convert that summary HTML into markdown for sync output.
