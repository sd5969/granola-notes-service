import { loadConfig } from "./config";
import { runSync } from "./sync";

async function main(): Promise<void> {
  const config = loadConfig();
  console.log(`Starting Granola sync (${config.folderMappings.length} folder mappings)`);
  await runSync(config);
}

main().catch((err) => {
  console.error("Fatal error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
