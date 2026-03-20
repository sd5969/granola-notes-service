import { execFile } from "child_process";

export function sendNotification(title: string, message: string): void {
  const script = `display notification "${message.replace(/"/g, '\\"')}" with title "${title.replace(/"/g, '\\"')}"`;
  execFile("osascript", ["-e", script], (err) => {
    if (err) {
      console.error(`Failed to send notification: ${err.message}`);
    }
  });
}
