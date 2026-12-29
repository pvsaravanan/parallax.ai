import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { asc } from "drizzle-orm";
import { db } from "../db/index.js";
import { models, votes } from "../db/schema.js";
import { pseudonymize } from "./anonymizer.js";

const WEEK = 7 * 86_400_000;
export const exportDir = () => path.resolve(process.env.EXPORT_DIR ?? "exports");

export interface ExportManifest {
  file: string;
  createdAt: string;
  rows: number;
  columns: string[];
}

const COLUMNS = ["date", "model_a", "model_b", "winner", "category", "voter"];

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * Writes the public dataset: every vote, with model names, outcome, category, the day it was
 * cast (no time of day) and a pseudonymous voter id. No user ids, prompts or responses.
 */
export async function writeExport(now = new Date()): Promise<ExportManifest> {
  const names = new Map((await db.select({ id: models.id, name: models.name }).from(models)).map((m) => [m.id, m.name]));
  const rows = await db.select().from(votes).orderBy(asc(votes.createdAt));
  const lines = [COLUMNS.join(",")];
  for (const v of rows) {
    lines.push(
      [
        (v.createdAt ?? now).toISOString().slice(0, 10),
        names.get(v.modelAId) ?? String(v.modelAId),
        names.get(v.modelBId) ?? String(v.modelBId),
        v.winner,
        v.category ?? "",
        v.userId ? pseudonymize(v.userId) : "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  const dir = exportDir();
  await mkdir(dir, { recursive: true });
  const file = `parallax-battles-${now.toISOString().slice(0, 10)}.csv`;
  await writeFile(path.join(dir, file), lines.join("\n") + "\n");
  const manifest: ExportManifest = { file, createdAt: now.toISOString(), rows: rows.length, columns: COLUMNS };
  await writeFile(path.join(dir, "latest.json"), JSON.stringify(manifest, null, 2));
  console.log(`[export] wrote ${rows.length} votes to ${file}`);
  return manifest;
}

export async function latestExport(): Promise<ExportManifest | null> {
  try {
    return JSON.parse(await readFile(path.join(exportDir(), "latest.json"), "utf8"));
  } catch {
    return null;
  }
}

export async function listExports(): Promise<string[]> {
  try {
    return (await readdir(exportDir())).filter((f) => f.endsWith(".csv")).sort().reverse();
  } catch {
    return [];
  }
}

/** Checks hourly and writes a new export when the latest is a week old. */
export function startExportJob() {
  const tick = async () => {
    try {
      const latest = await latestExport();
      if (!latest || Date.now() - new Date(latest.createdAt).getTime() >= WEEK) await writeExport();
    } catch (err) {
      console.error("[export] failed:", err);
    }
  };
  tick();
  return setInterval(tick, 60 * 60_000);
}
