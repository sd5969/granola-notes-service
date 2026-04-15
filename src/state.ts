import * as fs from "fs";
import * as path from "path";
import { getConfigDir } from "./config";

export interface MeetingState {
  updatedAt: string;
  filePath: string;
  hadEnhancedNotes?: boolean;
  lastEnhancedAttemptAt?: string;
}

export interface SyncState {
  meetings: Record<string, MeetingState>;
}

const STATE_PATH = path.join(getConfigDir(), "state.json");

export function loadState(): SyncState {
  if (!fs.existsSync(STATE_PATH)) {
    return { meetings: {} };
  }
  const raw = fs.readFileSync(STATE_PATH, "utf-8");
  return JSON.parse(raw) as SyncState;
}

export function saveState(state: SyncState): void {
  const dir = path.dirname(STATE_PATH);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

const ENHANCED_RETRY_INTERVAL_MS = 30 * 60 * 1000;
const ENHANCED_BACKFILL_WINDOW_MS = 24 * 60 * 60 * 1000;

interface UpdateCheckOptions {
  includeEnhanced: boolean;
  createdAt: string;
}

export function needsUpdate(
  state: SyncState,
  meetingId: string,
  updatedAt: string,
  options: UpdateCheckOptions,
): boolean {
  const existing = state.meetings[meetingId];
  if (!existing) return true;
  if (!fs.existsSync(existing.filePath)) return true;
  if (existing.updatedAt !== updatedAt) return true;
  return shouldRetryEnhancedBackfill(existing, options);
}

function shouldRetryEnhancedBackfill(existing: MeetingState, options: UpdateCheckOptions): boolean {
  if (!options.includeEnhanced) {
    return false;
  }

  if (existing.hadEnhancedNotes === true) {
    return false;
  }

  const createdAtMs = Date.parse(options.createdAt);
  if (Number.isNaN(createdAtMs)) {
    return false;
  }

  const ageMs = Date.now() - createdAtMs;
  if (ageMs > ENHANCED_BACKFILL_WINDOW_MS) {
    return false;
  }

  const lastAttemptMs = existing.lastEnhancedAttemptAt ? Date.parse(existing.lastEnhancedAttemptAt) : 0;
  if (Number.isNaN(lastAttemptMs)) {
    return true;
  }

  return Date.now() - lastAttemptMs >= ENHANCED_RETRY_INTERVAL_MS;
}
