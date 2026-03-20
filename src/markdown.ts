import type { GranolaMeeting } from "./granola";

function sanitizeFilename(title: string | null): string {
  const safe = title || "Untitled";
  return safe
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .substring(0, 80);
}

function formatDate(isoDate: string): string {
  return isoDate.slice(0, 10);
}

function getAttendeeNames(meeting: GranolaMeeting): string[] {
  const names: string[] = [];
  if (meeting.people?.creator?.name) {
    names.push(meeting.people.creator.name);
  }
  if (meeting.people?.attendees) {
    for (const a of meeting.people.attendees) {
      if (a.name) names.push(a.name);
    }
  }
  return names;
}

export function buildFilename(meeting: GranolaMeeting): string {
  const date = formatDate(meeting.created_at);
  const title = sanitizeFilename(meeting.title || "Untitled");
  const shortId = meeting.id.slice(0, 8);
  return `${date}_${title}_${shortId}.md`;
}

export function buildMarkdown(
  meeting: GranolaMeeting,
  enhanced: string,
  transcript: string,
  includeEnhanced: boolean,
  includeTranscript: boolean,
): string {
  const attendees = getAttendeeNames(meeting);
  const syncedAt = new Date().toISOString();

  const lines: string[] = [
    "---",
    `id: ${meeting.id}`,
    `title: "${(meeting.title || "Untitled").replace(/"/g, '\\"')}"`,
    `date: ${meeting.created_at}`,
    `updated_at: ${meeting.updated_at}`,
    `attendees: [${attendees.join(", ")}]`,
    `synced_at: ${syncedAt}`,
    "---",
    "",
  ];

  if (includeEnhanced && enhanced) {
    lines.push("## AI-Enhanced Notes", "", enhanced, "");
  }

  if (includeTranscript && transcript) {
    lines.push("## Transcript", "", transcript, "");
  }

  return lines.join("\n");
}
