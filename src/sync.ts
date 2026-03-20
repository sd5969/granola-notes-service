import * as fs from "fs";
import * as path from "path";
import type { Config, FolderMapping } from "./config";
import { listMeetings, getEnhancedNotes, getTranscript, type GranolaMeeting } from "./granola";
import { buildFilename, buildMarkdown } from "./markdown";
import { sendNotification } from "./notify";
import { loadState, saveState, needsUpdate, type SyncState } from "./state";

export async function runSync(config: Config): Promise<void> {
  const state = loadState();
  let synced = 0;
  let skipped = 0;
  let errors = 0;

  let authFailed = false;

  for (const mapping of config.folderMappings) {
    try {
      const result = await syncFolder(mapping, config, state);
      synced += result.synced;
      skipped += result.skipped;
      errors += result.errors;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Error syncing folder "${mapping.granolaFolderName}": ${msg}`);
      if (isAuthError(msg)) {
        authFailed = true;
        break;
      }
      errors++;
    }
  }

  if (authFailed) {
    console.error("Authentication failed. Run: granola auth login");
    sendNotification(
      "Granola Sync: Auth Expired",
      "Run 'granola auth login' in your terminal to re-authenticate.",
    );
  }

  saveState(state);

  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] Sync complete: ${synced} synced, ${skipped} unchanged, ${errors} errors`);
}

interface SyncResult {
  synced: number;
  skipped: number;
  errors: number;
}

async function syncFolder(
  mapping: FolderMapping,
  config: Config,
  state: SyncState,
): Promise<SyncResult> {
  let synced = 0;
  let skipped = 0;
  let errors = 0;

  const meetings = await listMeetings(mapping.granolaFolderId);
  console.log(`  Folder "${mapping.granolaFolderName}": ${meetings.length} meetings found`);

  for (const meeting of meetings) {
    if (!needsUpdate(state, meeting.id, meeting.updated_at)) {
      skipped++;
      continue;
    }

    try {
      await syncMeeting(meeting, mapping.targetPath, config, state);
      synced++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`  Error syncing "${meeting.title}" (${meeting.id}): ${msg}`);
      errors++;
    }
  }

  return { synced, skipped, errors };
}

async function syncMeeting(
  meeting: GranolaMeeting,
  targetPath: string,
  config: Config,
  state: SyncState,
): Promise<void> {
  fs.mkdirSync(targetPath, { recursive: true });

  const [enhanced, transcript] = await Promise.all([
    config.includeEnhanced ? getEnhancedNotes(meeting.id) : Promise.resolve(""),
    config.includeTranscript ? getTranscript(meeting.id) : Promise.resolve(""),
  ]);

  const filename = buildFilename(meeting);
  const content = buildMarkdown(meeting, enhanced, transcript, config.includeEnhanced, config.includeTranscript);
  const filePath = path.join(targetPath, filename);

  // If the meeting was previously synced with a different filename, remove the old file
  const existing = state.meetings[meeting.id];
  if (existing && existing.filePath !== filePath && fs.existsSync(existing.filePath)) {
    fs.unlinkSync(existing.filePath);
    console.log(`  Renamed: ${path.basename(existing.filePath)} -> ${filename}`);
  }

  fs.writeFileSync(filePath, content, "utf-8");
  console.log(`  Synced: ${filename}`);

  state.meetings[meeting.id] = {
    updatedAt: meeting.updated_at,
    filePath,
  };
}

function isAuthError(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes("authentication") || lower.includes("unauthorized") || lower.includes("auth") || lower.includes("401") || lower.includes("credential");
}
