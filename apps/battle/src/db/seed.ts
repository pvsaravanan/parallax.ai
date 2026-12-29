import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { MODEL_CATALOG } from "@parallax/shared";
import { models, votes, type NewModel } from "./schema.js";

// Development data. The models come from the shared catalog; the votes are random mock data
// spread over the last 60 days, so the leaderboard and time-window filters have something to show.
const MODELS_TO_SEED: NewModel[] = MODEL_CATALOG.map((m) => ({
  name: m.id,
  version: m.version,
  family: m.family,
  isActive: !m.retired,
  eloScore: 1000,
  voteCount: 0,
}));

const CATEGORIES = ["coding", "reasoning", "creative", "factual_qa", "instruction_following"];
const WINNERS = ["A", "B", "TIE", "BOTH_BAD"] as const;

async function seed() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  // A transaction must run on a single connection, so check one out of the pool.
  const client = await pool.connect();
  const db = drizzle(client);

  try {
    await client.query("BEGIN");

    // Check if models already exist
    const existing = await db.select().from(models);
    if (existing.length > 0) {
      console.log("Models already seeded, skipping...");
    } else {
      await db.insert(models).values(MODELS_TO_SEED);
      console.log(`Inserted ${MODELS_TO_SEED.length} models`);
    }
    // Add catalog models introduced after the first seed.
    const known = new Set((await db.select({ name: models.name }).from(models)).map((m) => m.name));
    const missing = MODELS_TO_SEED.filter((m) => !known.has(m.name));
    if (existing.length > 0 && missing.length > 0) {
      await db.insert(models).values(missing);
      console.log(`Inserted ${missing.length} new catalog models`);
    }

    // Generate 500 mock votes if votes table is empty
    const existingVotes = await db.select().from(votes);
    if (existingVotes.length > 0) {
      console.log("Votes already seeded, skipping...");
    } else {
      const allModels = await db.select().from(models);
      if (allModels.length === 0) throw new Error("No models found");

      const mockVotes = [];
      for (let i = 0; i < 500; i++) {
        const modelA = allModels[Math.floor(Math.random() * allModels.length)];
        let modelB = allModels[Math.floor(Math.random() * allModels.length)];
        while (modelB.id === modelA.id) {
          modelB = allModels[Math.floor(Math.random() * allModels.length)];
        }

        mockVotes.push({
          sessionId: crypto.randomUUID(),
          modelAId: modelA.id,
          modelBId: modelB.id,
          winner: WINNERS[Math.floor(Math.random() * WINNERS.length)],
          category: CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)],
          userId: `seed_${i % 50}`,
          createdAt: new Date(Date.now() - Math.random() * 60 * 86_400_000),
        });
      }

      // Insert in batches
      const BATCH_SIZE = 100;
      for (let i = 0; i < mockVotes.length; i += BATCH_SIZE) {
        const batch = mockVotes.slice(i, i + BATCH_SIZE);
        await db.insert(votes).values(batch);
      }
      console.log(`Inserted ${mockVotes.length} mock votes (random, for development only)`);
    }

    await client.query("COMMIT");
    console.log("Seed completed successfully");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Seed failed:", err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
