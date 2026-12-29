import { eq } from "drizzle-orm";
import { MODEL_CATALOG } from "@parallax/shared";
import { db } from "../db/index.js";
import { models } from "../db/schema.js";

/**
 * Makes the models table match the shared catalog: adds new versions and marks retired ones
 * inactive. Rows are never deleted, so retired versions keep their votes and leaderboard history.
 */
export async function syncCatalog(): Promise<{ added: number; deactivated: number; reactivated: number }> {
  const rows = await db.select().from(models);
  const byName = new Map(rows.map((r) => [r.name, r]));
  let added = 0;
  let deactivated = 0;
  let reactivated = 0;
  for (const m of MODEL_CATALOG) {
    const row = byName.get(m.id);
    const active = !m.retired;
    if (!row) {
      await db.insert(models).values({ name: m.id, version: m.version, family: m.family, isActive: active });
      added++;
    } else if (row.isActive !== active) {
      await db.update(models).set({ isActive: active }).where(eq(models.id, row.id));
      if (active) reactivated++;
      else deactivated++;
    }
  }
  return { added, deactivated, reactivated };
}
