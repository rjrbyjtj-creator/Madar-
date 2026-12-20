import type { Server } from "node:http";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { connectDB } from "./config/database.js";
import { env } from "./config/env.js";
import { ensureAIJobIndexes } from "./models/AIJob.js";
import { seedDefaultAdmin } from "./services/seed.service.js";
import { seedDefaultThemes } from "./services/theme.service.js";
import { seedDefaultArticles } from "./services/articles.service.js";
import { initializeMusicStore } from "./services/music-store.service.js";
import { initializeQuestionBankStore } from "./services/question-bank-store.service.js";
import { startAIJobWorker, stopAIJobWorker } from "./services/ai-job-worker.service.js";
import { startTelegramBot, stopTelegramBot } from "./services/telegram.service.js";
import { startTelegramFilesBot, stopTelegramFilesBot, migrateLegacyMusicAudioToTurso } from "./services/telegram-files.service.js";
import { logger } from "./utils/logger.js";

let shuttingDown = false;

async function shutdown(signal: string, server: Server): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info({ signal }, "Shutting down...");

  const forceExit = setTimeout(() => process.exit(1), 10_000);
  forceExit.unref();

  const serverClosed = new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
  stopAIJobWorker();
  // Abort Telegram long-poll requests and wait for both pollers to release their
  // MongoDB leases before closing the database connection.
  await Promise.all([stopTelegramBot(), stopTelegramFilesBot()]);
  await serverClosed;
  await mongoose.connection.close();

  process.exit(0);
}

async function startServer(): Promise<void> {
  try {
    await connectDB();
    try { await ensureAIJobIndexes(); }
    catch (error) { logger.warn({ err: error instanceof Error ? error.message : error }, "AI job TTL index setup failed"); }
    try { await initializeMusicStore(); } catch (error) { console.error("[MUSIC_DB] Turso initialization failed; other backend features will continue:", error instanceof Error ? error.message : error); }
    try { await initializeQuestionBankStore(); } catch (error) { console.error("[QUESTION_BANK] Turso initialization failed; other backend features will continue:", error instanceof Error ? error.message : error); }
    await seedDefaultAdmin();
    await seedDefaultThemes();
    await seedDefaultArticles();
    startTelegramBot();
    startTelegramFilesBot();
    startAIJobWorker();

    const server = createApp().listen(env.PORT, () => {
      logger.info(`Server running on http://localhost:${env.PORT}`);
    });
    void migrateLegacyMusicAudioToTurso().catch(error => console.error("[MUSIC_MIGRATION] Background migration failed:", error instanceof Error ? error.message : error));

    process.on("SIGINT", () => void shutdown("SIGINT", server));
    process.on("SIGTERM", () => void shutdown("SIGTERM", server));
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
}

void startServer();
