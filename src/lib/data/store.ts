import { isLocalFallbackAllowed } from "@/lib/supabase/config";
import fs from "node:fs";
import path from "node:path";
import { createSeedDatabaseState, type SeedDatabaseState } from "./seedData";

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "tournament-db.json");

let fallbackMemoryState: SeedDatabaseState | null = null;

export function readLocalStore(): SeedDatabaseState {
  if (!isLocalFallbackAllowed()) throw new Error("Local demo storage is disabled in production.");
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as SeedDatabaseState;
      parsed.emailVerificationChallenges ??= [];
      fallbackMemoryState = parsed;
      return parsed;
    }
  } catch {
    if (fallbackMemoryState) return fallbackMemoryState;
  }

  if (fallbackMemoryState) {
    return fallbackMemoryState;
  }

  const seeded = createSeedDatabaseState();
  writeLocalStore(seeded);
  return seeded;
}

export function writeLocalStore(next: SeedDatabaseState): void {
  fallbackMemoryState = next;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(next, null, 2), "utf8");
  } catch {
    // Keep in-memory state if filesystem is read-only
  }
}

export function mutateLocalStore<T>(fn: (state: SeedDatabaseState) => T): T {
  const state = readLocalStore();
  const result = fn(state);
  writeLocalStore(state);
  return result;
}
