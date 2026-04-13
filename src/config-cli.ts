import * as path from "path";
import { createInterface } from "readline/promises";
import { stdin as input, stdout as output } from "process";
import { loadConfig, saveConfig, type Config, type FolderMapping } from "./config";
import { listFolders, type GranolaFolder } from "./granola";

async function main(): Promise<void> {
  const config = loadConfig({ allowEmpty: true });
  const folders = await listFolders();
  const rl = createInterface({ input, output });

  try {
    const updated = await runMenu(config, folders, rl);
    if (!updated) {
      console.log("No changes made.");
      return;
    }

    saveConfig(config);
    console.log("Saved config.");
  } finally {
    rl.close();
  }
}

async function runMenu(
  config: Config,
  folders: GranolaFolder[],
  rl: ReturnType<typeof createInterface>,
): Promise<boolean> {
  let changed = false;

  while (true) {
    const unmapped = getUnmappedFolders(config, folders);
    console.log("\nGranola Config Manager");
    console.log(`- Granola folders: ${folders.length}`);
    console.log(`- Mapped folders: ${config.folderMappings.length}`);
    console.log(`- Unmapped folders: ${unmapped.length}`);

    if (unmapped.length > 0) {
      console.log("Unmapped:");
      for (const folder of unmapped) {
        const suggested = suggestPaths(folder.name, config);
        console.log(`  - ${folder.name} (${folder.id})`);
        if (suggested.length > 0) {
          console.log(`    Suggested target: ${suggested[0]}`);
        }
      }
    }

    console.log("\nActions");
    console.log("1. Add mapping for an unmapped folder");
    console.log("2. Remap an existing folder target path");
    console.log("3. List all current mappings");
    console.log("4. Save and exit");
    console.log("5. Exit without saving");

    const choice = (await rl.question("Select an action [1-5]: ")).trim();

    if (choice === "1") {
      const wasChanged = await addMapping(config, folders, rl);
      changed = changed || wasChanged;
      continue;
    }

    if (choice === "2") {
      const wasChanged = await remapExisting(config, rl);
      changed = changed || wasChanged;
      continue;
    }

    if (choice === "3") {
      printMappings(config.folderMappings);
      continue;
    }

    if (choice === "4") {
      return changed;
    }

    if (choice === "5") {
      return false;
    }

    console.log("Invalid option.");
  }
}

function getUnmappedFolders(config: Config, folders: GranolaFolder[]): GranolaFolder[] {
  const mappedIds = new Set(config.folderMappings.map((m) => m.granolaFolderId));
  return folders.filter((folder) => !mappedIds.has(folder.id));
}

async function addMapping(
  config: Config,
  folders: GranolaFolder[],
  rl: ReturnType<typeof createInterface>,
): Promise<boolean> {
  const unmapped = getUnmappedFolders(config, folders);
  if (unmapped.length === 0) {
    console.log("All folders are already mapped.");
    return false;
  }

  const folder = await selectFolder(unmapped, rl, "Select unmapped folder number");
  if (!folder) {
    return false;
  }

  const targetPath = await chooseTargetPath(folder.name, config, rl);
  if (!targetPath) {
    console.log("Cancelled.");
    return false;
  }

  config.folderMappings.push({
    granolaFolderId: folder.id,
    granolaFolderName: folder.name,
    targetPath,
  });
  console.log(`Added mapping: ${folder.name} -> ${targetPath}`);
  return true;
}

async function remapExisting(config: Config, rl: ReturnType<typeof createInterface>): Promise<boolean> {
  if (config.folderMappings.length === 0) {
    console.log("No mappings found.");
    return false;
  }

  console.log("Existing mappings:");
  config.folderMappings.forEach((mapping, index) => {
    console.log(`  ${index + 1}. ${mapping.granolaFolderName} -> ${mapping.targetPath}`);
  });

  const raw = (await rl.question("Select mapping number to remap: ")).trim();
  const index = Number.parseInt(raw, 10) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= config.folderMappings.length) {
    console.log("Invalid mapping number.");
    return false;
  }

  const mapping = config.folderMappings[index];
  const targetPath = await chooseTargetPath(mapping.granolaFolderName, config, rl, mapping.targetPath);
  if (!targetPath) {
    console.log("Cancelled.");
    return false;
  }

  if (targetPath === mapping.targetPath) {
    console.log("Path unchanged.");
    return false;
  }

  config.folderMappings[index] = {
    ...mapping,
    targetPath,
  };
  console.log(`Updated mapping: ${mapping.granolaFolderName} -> ${targetPath}`);
  return true;
}

function printMappings(mappings: FolderMapping[]): void {
  if (mappings.length === 0) {
    console.log("No mappings configured.");
    return;
  }

  console.log("Current mappings:");
  for (const mapping of mappings) {
    console.log(`- ${mapping.granolaFolderName} (${mapping.granolaFolderId})`);
    console.log(`  ${mapping.targetPath}`);
  }
}

async function selectFolder(
  folders: GranolaFolder[],
  rl: ReturnType<typeof createInterface>,
  prompt: string,
): Promise<GranolaFolder | null> {
  console.log("Folders:");
  folders.forEach((folder, index) => {
    console.log(`  ${index + 1}. ${folder.name} (${folder.id})`);
  });

  const raw = (await rl.question(`${prompt} (blank to cancel): `)).trim();
  if (raw.length === 0) {
    return null;
  }

  const index = Number.parseInt(raw, 10) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= folders.length) {
    console.log("Invalid folder number.");
    return null;
  }

  return folders[index];
}

async function chooseTargetPath(
  folderName: string,
  config: Config,
  rl: ReturnType<typeof createInterface>,
  currentPath?: string,
): Promise<string | null> {
  const suggestions = suggestPaths(folderName, config, currentPath);

  if (currentPath) {
    console.log(`Current path: ${currentPath}`);
  }

  if (suggestions.length > 0) {
    console.log("Suggested target paths:");
    suggestions.forEach((value, index) => {
      console.log(`  ${index + 1}. ${value}`);
    });
    console.log(`  ${suggestions.length + 1}. Enter a custom path`);

    const raw = (await rl.question(`Choose [1-${suggestions.length + 1}] (blank to cancel): `)).trim();
    if (raw.length === 0) {
      return null;
    }

    const selected = Number.parseInt(raw, 10);
    if (!Number.isInteger(selected) || selected < 1 || selected > suggestions.length + 1) {
      console.log("Invalid selection.");
      return null;
    }

    if (selected <= suggestions.length) {
      return suggestions[selected - 1];
    }
  }

  const custom = (await rl.question("Enter target path: ")).trim();
  if (custom.length === 0) {
    return null;
  }
  return custom;
}

function suggestPaths(folderName: string, config: Config, currentPath?: string): string[] {
  const safeFolder = sanitizeSegment(folderName);
  const values = new Set<string>();

  if (currentPath) {
    values.add(currentPath);
  }

  if (config.defaultTargetPath) {
    values.add(path.join(config.defaultTargetPath, safeFolder));
    values.add(path.join(config.defaultTargetPath, safeFolder, "Transcripts"));
  }

  for (const mapping of config.folderMappings) {
    const notePattern = /^(.*\/Notes)\/[^/]+\/(Transcripts)\/?$/;
    const noteMatch = mapping.targetPath.match(notePattern);
    if (noteMatch) {
      values.add(path.join(noteMatch[1], safeFolder, noteMatch[2]));
    }

    const parent = path.dirname(mapping.targetPath);
    values.add(path.join(parent, safeFolder));

    const baseName = path.basename(mapping.targetPath);
    if (baseName.toLowerCase() === "transcripts") {
      values.add(path.join(parent, safeFolder, "Transcripts"));
      values.add(path.join(parent, safeFolder));
    }
  }

  const normalized = Array.from(values).map((p) => path.normalize(p));
  const unique = Array.from(new Set(normalized));

  return unique.slice(0, 6);
}

function sanitizeSegment(value: string): string {
  return value.replace(/[<>:"\\|?*]/g, " ").replace(/\s+/g, " ").trim();
}

main().catch((err) => {
  console.error("Fatal error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
