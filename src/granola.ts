import { execFile } from "child_process";

const GRANOLA_BIN = "granola";
const EXEC_TIMEOUT_MS = 30_000;

interface ExecResult {
  stdout: string;
  stderr: string;
}

function exec(args: string[]): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    execFile(GRANOLA_BIN, args, { timeout: EXEC_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`granola ${args.join(" ")} failed: ${stderr || err.message}`));
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

export interface GranolaMeeting {
  id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
  workspace_id: string;
  people?: {
    creator?: { name: string; email: string };
    attendees?: Array<{ name: string; email?: string }>;
  };
}

export async function listMeetings(folderId: string): Promise<GranolaMeeting[]> {
  const { stdout } = await exec(["meeting", "list", "--folder", folderId, "--output", "json", "--limit", "100"]);
  return JSON.parse(stdout);
}

export async function listAllMeetings(limit = 100): Promise<GranolaMeeting[]> {
  const { stdout } = await exec(["meeting", "list", "--output", "json", "--limit", String(limit)]);
  return JSON.parse(stdout);
}

export async function getEnhancedNotes(meetingId: string): Promise<string> {
  try {
    const { stdout } = await exec(["meeting", "enhanced", meetingId, "--no-pager"]);
    return stdout.trim();
  } catch (err) {
    if (isAuthError(err)) {
      throw err;
    }
    return "";
  }
}

export async function getTranscript(meetingId: string): Promise<string> {
  try {
    const { stdout } = await exec(["meeting", "transcript", meetingId, "--no-pager"]);
    return stdout.trim();
  } catch (err) {
    if (isAuthError(err)) {
      throw err;
    }
    return "";
  }
}

export async function getMeetingDetail(meetingId: string): Promise<GranolaMeeting> {
  const { stdout } = await exec(["meeting", "export", meetingId, "--format", "json"]);
  return JSON.parse(stdout);
}

export async function login(): Promise<void> {
  await exec(["auth", "login"]);
}

function isAuthError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  return lower.includes("authentication") || lower.includes("unauthorized") || lower.includes("auth") || lower.includes("401") || lower.includes("credential");
}
