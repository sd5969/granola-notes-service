import * as fs from "fs";
import * as path from "path";
import { getConfigDir } from "./config";

export interface MeetingState {
  updatedAt: string;
  filePath: string;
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

export function needsUpdate(state: SyncState, meetingId: string, updatedAt: string): boolean {
  const existing = state.meetings[meetingId];
  if (!existing) return true;
  if (!fs.existsSync(existing.filePath)) return true;
  return existing.updatedAt !== updatedAt;
}
