import * as fs from "fs";
import * as path from "path";
import type { Config, FolderMapping } from "./config";
import { listMeetings, getEnhancedNotes, getTranscript, login, type GranolaMeeting } from "./granola";
import { buildFilename, buildMarkdown } from "./markdown";
import { sendNotification } from "./notify";
import { loadState, saveState, needsUpdate, type SyncState } from "./state";

export async function runSync(config: Config): Promise<void> {
  const state = loadState();

  const loginOk = await attemptAutoLogin();
  if (!loginOk) {
    sendNotification(
      "Granola Sync: Auth Expired",
      "Re-login failed. Open Granola desktop, then run sync again.",
    );
    return;
  }

  let totals: SyncResult = { synced: 0, skipped: 0, errors: 0 };
  const firstPass = await syncAllFolders(config, state);
  totals = addResults(totals, firstPass);

  if (firstPass.authFailed) {
    console.warn("Authentication expired mid-sync. Attempting re-login...");
    const reLoginOk = await attemptAutoLogin();
    if (reLoginOk) {
      const retryPass = await syncAllFolders(config, state);
      totals = addResults(totals, retryPass);
      if (retryPass.authFailed) {
        sendNotification(
          "Granola Sync: Auth Expired",
          "Re-login failed. Open Granola desktop, then run sync again.",
        );
      }
    } else {
      sendNotification(
        "Granola Sync: Auth Expired",
        "Re-login failed. Open Granola desktop, then run sync again.",
      );
    }
  }

  saveState(state);

  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] Sync complete: ${totals.synced} synced, ${totals.skipped} unchanged, ${totals.errors} errors`);
}

interface SyncResult {
  synced: number;
  skipped: number;
  errors: number;
}

interface SyncPassResult extends SyncResult {
  authFailed: boolean;
}

async function syncAllFolders(config: Config, state: SyncState): Promise<SyncPassResult> {
  let synced = 0;
  let skipped = 0;
  let errors = 0;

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
        return { synced, skipped, errors, authFailed: true };
      }
      errors++;
    }
  }

  return { synced, skipped, errors, authFailed: false };
}

function addResults(base: SyncResult, next: SyncResult): SyncResult {
  return {
    synced: base.synced + next.synced,
    skipped: base.skipped + next.skipped,
    errors: base.errors + next.errors,
  };
}

async function attemptAutoLogin(): Promise<boolean> {
  try {
    await login();
    console.log("Automatic re-login succeeded.");
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Automatic re-login failed: ${msg}`);
    return false;
  }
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
    if (!needsUpdate(state, meeting.id, meeting.updated_at, {
      includeEnhanced: config.includeEnhanced,
      createdAt: meeting.created_at,
    })) {
      skipped++;
      continue;
    }

    try {
      await syncMeeting(meeting, mapping.targetPath, config, state);
      synced++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`  Error syncing "${meeting.title}" (${meeting.id}): ${msg}`);
      if (isAuthError(msg)) {
        throw err;
      }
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
  const syncedAt = new Date().toISOString();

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
    hadEnhancedNotes: config.includeEnhanced ? enhanced.trim().length > 0 : existing?.hadEnhancedNotes,
    lastEnhancedAttemptAt: config.includeEnhanced ? syncedAt : existing?.lastEnhancedAttemptAt,
  };
}

function isAuthError(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes("authentication") || lower.includes("unauthorized") || lower.includes("auth") || lower.includes("401") || lower.includes("credential");
}
