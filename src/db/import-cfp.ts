import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import {
  CFP_GAME_COUNT,
  CFP_TEAM_COUNT,
  CFP_YEAR,
  fetchCfpField,
  importCfp,
  loadCfpField,
  saveCfpField,
  validateCfpField,
} from "../lib/cfp-import";

// --fetch downloads the field from CBS into data/cfp-<year>.json first;
// otherwise the saved file is imported.
async function main() {
  const field = process.argv.includes("--fetch")
    ? await fetchCfpField()
    : await loadCfpField();
  const playoff = validateCfpField(field);
  if (process.argv.includes("--fetch")) {
    await saveCfpField(field);
    console.log(`Saved the ${CFP_YEAR} playoff field from CBS`);
  }
  console.log(
    `Validated ${playoff.teamRows.size} teams and ${playoff.gameRows.length} games for the ${CFP_YEAR} playoff`,
  );
  if (process.argv.includes("--dry-run")) return;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await importCfp(drizzle(pool), playoff, {
      replace: process.argv.includes("--replace"),
    });
    console.log(
      `Database verified: ${CFP_TEAM_COUNT} teams and ${CFP_GAME_COUNT} games`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Playoff import failed");
  process.exitCode = 1;
});
