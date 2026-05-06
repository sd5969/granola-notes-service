#!/usr/bin/env node
/**
 * One-shot cleanup: strip the "Chat with meeting transcript: https://notes.granola.ai/..."
 * footer from every previously-synced markdown file referenced in ~/.granola-sync/state.json.
 *
 * Usage:
 *   node scripts/strip-chat-footer.js [--dry-run]
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const STATE_PATH = path.join(os.homedir(), ".granola-sync", "state.json");

function stripGranolaChatLink(text) {
  if (!text) return text;
  const trailing = text.endsWith("\n") ? "\n" : "";
  const cleaned = text
    .replace(/^.*chat with meeting transcript.*$\n?/gim, "")
    .replace(/^\s*https?:\/\/notes\.granola\.ai\/\S+\s*$\n?/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\s+$/, "");
  return cleaned + trailing;
}

function main() {
  const dryRun = process.argv.includes("--dry-run");

  if (!fs.existsSync(STATE_PATH)) {
    console.error(`No sync state found at ${STATE_PATH}.`);
    process.exit(1);
  }

  const state = JSON.parse(fs.readFileSync(STATE_PATH, "utf-8"));
  const ids = Object.keys(state.meetings || {});
  console.log(`Scanning ${ids.length} known meeting files (dryRun=${dryRun})...`);

  let changed = 0;
  let unchanged = 0;
  let missing = 0;

  for (const id of ids) {
    const entry = state.meetings[id];
    if (!entry || !entry.filePath) continue;
    if (!fs.existsSync(entry.filePath)) {
      missing++;
      continue;
    }
    const original = fs.readFileSync(entry.filePath, "utf-8");
    const cleaned = stripGranolaChatLink(original);
    if (cleaned === original) {
      unchanged++;
      continue;
    }
    if (!dryRun) {
      fs.writeFileSync(entry.filePath, cleaned, "utf-8");
    }
    changed++;
    console.log(`  ${dryRun ? "[would clean]" : "[cleaned]"} ${entry.filePath}`);
  }

  console.log(`\nDone. changed=${changed} unchanged=${unchanged} missing=${missing}`);
}

main();
