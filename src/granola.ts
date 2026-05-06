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

interface GranolaMeetingPanel {
  title?: string;
  content?: string;
}

interface GranolaMeetingExport extends GranolaMeeting {
  notes_markdown?: string;
  summary?: string | null;
  last_viewed_panel?: GranolaMeetingPanel | null;
}

export interface GranolaFolder {
  id: string;
  name: string;
  title?: string;
  created_at?: string;
  document_count?: number;
}

export async function listFolders(): Promise<GranolaFolder[]> {
  const { stdout } = await exec(["folder", "list", "--output", "json"]);
  return JSON.parse(stdout);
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
    const enhanced = stripGranolaChatLink(stdout.trim());
    if (enhanced) {
      return enhanced;
    }
  } catch {
    // Fall back to export data below.
  }

  try {
    const detail = await getMeetingDetail(meetingId);
    return stripGranolaChatLink(extractSummaryFromExport(detail));
  } catch {
    return "";
  }
}

function stripGranolaChatLink(text: string): string {
  if (!text) return text;
  // Granola appends a "Chat with meeting transcript: https://notes.granola.ai/t/<id>"
  // footer (sometimes wrapped in markdown link syntax) to enhanced notes. Strip it.
  const cleaned = text
    .replace(/^.*chat with meeting transcript.*$\n?/gim, "")
    .replace(/^\s*https?:\/\/notes\.granola\.ai\/\S+\s*$\n?/gim, "")
    .replace(/\n{3,}/g, "\n\n");
  return cleaned.trim();
}

export async function getTranscript(meetingId: string): Promise<string> {
  try {
    const { stdout } = await exec(["meeting", "transcript", meetingId, "--no-pager"]);
    return stdout.trim();
  } catch {
    return "";
  }
}

export async function getMeetingDetail(meetingId: string): Promise<GranolaMeetingExport> {
  const { stdout } = await exec(["meeting", "export", meetingId, "--format", "json"]);
  return JSON.parse(stdout);
}

export async function login(): Promise<void> {
  await exec(["auth", "login"]);
}

function extractSummaryFromExport(meeting: GranolaMeetingExport): string {
  if (meeting.summary?.trim()) {
    return meeting.summary.trim();
  }

  const panel = meeting.last_viewed_panel;
  if (panel?.title?.trim().toLowerCase() !== "summary") {
    return "";
  }

  if (!panel.content?.trim()) {
    return "";
  }

  return htmlSummaryToMarkdown(panel.content);
}

function htmlSummaryToMarkdown(html: string): string {
  let text = html;

  text = text.replace(/\r/g, "");
  text = text.replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gis, (_match, href, label) => {
    const cleanLabel = stripTags(label).trim() || href;
    return `[${decodeHtmlEntities(cleanLabel)}](${href})`;
  });
  text = text.replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gis, (_match, content) => {
    return `### ${decodeHtmlEntities(stripTags(content).trim())}\n\n`;
  });
  text = text.replace(/<li[^>]*>(.*?)<\/li>/gis, (_match, content) => {
    const normalized = normalizeInlineHtml(content);
    return `- ${normalized}\n`;
  });
  text = text.replace(/<ul[^>]*>/gi, "");
  text = text.replace(/<\/ul>/gi, "\n");
  text = text.replace(/<p[^>]*>(.*?)<\/p>/gis, (_match, content) => {
    return `${normalizeInlineHtml(content)}\n\n`;
  });
  text = text.replace(/<hr\s*\/?>/gi, "\n---\n\n");
  text = text.replace(/<br\s*\/?>/gi, "\n");
  text = stripTags(text);
  text = decodeHtmlEntities(text);
  text = text.replace(/\n{3,}/g, "\n\n");

  return text.trim();
}

function normalizeInlineHtml(html: string): string {
  return decodeHtmlEntities(
    stripTags(html)
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function stripTags(value: string): string {
  return value.replace(/<[^>]+>/g, "");
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}
