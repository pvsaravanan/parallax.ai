import "dotenv/config";
import { pool } from "../db/index.js";
import { writeExport } from "../services/export.js";

writeExport()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
