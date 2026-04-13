import * as fs from "fs";
import * as path from "path";
import * as os from "os";

export interface FolderMapping {
  granolaFolderId: string;
  granolaFolderName: string;
  targetPath: string;
}

export interface Config {
  intervalMinutes: number;
  includeTranscript: boolean;
  includeEnhanced: boolean;
  folderMappings: FolderMapping[];
  defaultTargetPath: string | null;
}

const CONFIG_DIR = path.join(os.homedir(), ".granola-sync");
const CONFIG_PATH = path.join(CONFIG_DIR, "config.json");

const DEFAULT_CONFIG: Config = {
  intervalMinutes: 5,
  includeTranscript: true,
  includeEnhanced: true,
  folderMappings: [],
  defaultTargetPath: null,
};

export function getConfigDir(): string {
  return CONFIG_DIR;
}

export function getConfigPath(): string {
  return CONFIG_PATH;
}

export function loadConfig(options?: { allowEmpty?: boolean }): Config {
  if (!fs.existsSync(CONFIG_PATH)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(DEFAULT_CONFIG, null, 2));
    console.log(`Created default config at ${CONFIG_PATH}`);
    console.log("Edit it to add folder mappings before running sync.");
    process.exit(0);
  }

  const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
  const parsed = JSON.parse(raw) as Partial<Config>;

  const config: Config = {
    intervalMinutes: parsed.intervalMinutes ?? DEFAULT_CONFIG.intervalMinutes,
    includeTranscript: parsed.includeTranscript ?? DEFAULT_CONFIG.includeTranscript,
    includeEnhanced: parsed.includeEnhanced ?? DEFAULT_CONFIG.includeEnhanced,
    folderMappings: parsed.folderMappings ?? DEFAULT_CONFIG.folderMappings,
    defaultTargetPath: parsed.defaultTargetPath ?? DEFAULT_CONFIG.defaultTargetPath,
  };

  const allowEmpty = options?.allowEmpty ?? false;
  if (!allowEmpty && config.folderMappings.length === 0 && !config.defaultTargetPath) {
    console.error("No folder mappings or defaultTargetPath configured.");
    console.error(`Edit ${CONFIG_PATH} to add at least one folder mapping.`);
    process.exit(1);
  }

  return config;
}

export function saveConfig(config: Config): void {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}
