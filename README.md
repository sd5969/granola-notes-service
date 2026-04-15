# Granola Notes Sync Service

Syncs meeting notes from [Granola](https://www.granola.ai/) into local folders on a configurable schedule using the [granola-cli](https://github.com/magarcia/granola-cli).

## Prerequisites

- Node.js 20+
- `granola-cli` installed globally and authenticated (`granola auth login`)

## Setup

```bash
npm install
npm run build
```

## Configuration

Config lives at `~/.granola-sync/config.json`. On first run, a default config is created.

```json
{
  "intervalMinutes": 5,
  "includeTranscript": true,
  "includeEnhanced": true,
  "folderMappings": [
    {
      "granolaFolderId": "<folder-uuid>",
      "granolaFolderName": "My Folder",
      "targetPath": "/absolute/path/to/output"
    }
  ],
  "defaultTargetPath": null
}
```

To find your folder IDs:

```bash
granola folder list --output json
```

### Interactive config manager

Use the built-in CLI helper to keep mappings up to date:

```bash
npm run build
npm run config
```

It can:
- show Granola folders that exist but are not mapped yet
- add mappings for newly created Granola folders
- remap existing folders to a different local target path
- suggest target paths for new folders based on your current mapping patterns

## Usage

### Manual sync

```bash
npm run sync
```

### Install as macOS LaunchAgent (auto-sync every N minutes)

```bash
./scripts/install.sh
```

View logs:

```bash
tail -f ~/.granola-sync/logs/sync.log
```

### Uninstall

```bash
./scripts/uninstall.sh
```

## How it works

Each sync cycle:

1. Reads folder mappings from config
2. Lists meetings per folder via `granola meeting list --folder <id>`
3. Compares `updated_at` against local state — skips unchanged meetings
4. Fetches AI-enhanced notes + transcript for new/updated meetings
5. Writes a markdown file with YAML frontmatter to the target folder

If a meeting is first synced before Granola finishes generating AI-enhanced notes, the service now retries recent meetings that are still missing enhanced notes and backfills the markdown once those notes become available.

Some Granola notes expose the visible app summary only through exported meeting metadata instead of the `meeting enhanced` CLI output. The sync now falls back to that exported summary panel when needed.

If credentials have expired, the service now attempts `granola auth login` automatically once and retries the sync cycle. This works when the Granola desktop app is already signed in. If auto re-login still fails, a notification is sent.

State is stored at `~/.granola-sync/state.json`. Only changed meetings trigger API calls, keeping the service lightweight.

## Output format

Each meeting produces a file like `2026-03-18_Meeting-Title_a1b2c3d4.md`:

```markdown
---
id: a1b2c3d4-...
title: "Meeting Title"
date: 2026-03-18T14:00:00Z
updated_at: 2026-03-18T15:00:00Z
attendees: [Alice, Bob]
synced_at: 2026-03-18T15:05:00Z
---

## AI-Enhanced Notes
...

## Transcript
...
```
