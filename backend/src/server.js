import { app } from "./app.js";
import { config } from "./config.js";
import { pool } from "./db/pool.js";

try {
  await pool.query("SELECT 1");
  const server = app.listen(config.port, () => {
    console.log(`UniGo API listening on http://localhost:${config.port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received; closing UniGo API.`);
    server.close(async (error) => {
      await pool.end();
      if (error) {
        console.error("Failed to close HTTP server:", error);
        process.exitCode = 1;
      }
    });
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
} catch (error) {
  console.error("Could not start UniGo API:", error);
  await pool.end();
  process.exitCode = 1;
}
