import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";

const LEASE_MS = 90_000;
const RENEW_EVERY_MS = 20_000;
const ACQUIRE_RETRY_MS = 5_000;

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, delayMs);
    signal.addEventListener("abort", finish, { once: true });
  });
}

/** Prevent overlapping deployments from polling the same Telegram bot simultaneously. */
export async function withTelegramPollingLease(
  botToken: string,
  botName: string,
  run: (canContinue: () => boolean, signal: AbortSignal) => Promise<void>,
  isRunning: () => boolean,
  stopSignal: AbortSignal,
): Promise<void> {
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB must be connected before Telegram polling starts.");

  const collection = db.collection("service_leases");
  await collection.createIndex({ leaseKey: 1 }, { unique: true, name: "telegram_poll_lease_key" });
  const leaseId = "telegram-poll:" + createHash("sha256").update(botToken).digest("hex");
  const ownerId = randomUUID();
  const controller = new AbortController();
  const abortFromStop = () => controller.abort(stopSignal.reason);
  if (stopSignal.aborted) abortFromStop();
  else stopSignal.addEventListener("abort", abortFromStop, { once: true });

  const canContinue = () => !controller.signal.aborted && isRunning();
  let leaseWaitDiagnosticLogged = false;

  const acquire = async (): Promise<boolean> => {
    const now = new Date();
    try {
      const result = await collection.updateOne(
        { leaseKey: leaseId, $or: [{ ownerId }, { expiresAt: { $lte: now } }] },
        { $set: { ownerId, expiresAt: new Date(now.getTime() + LEASE_MS) } },
        { upsert: true },
      );
      return result.matchedCount === 1 || result.upsertedCount === 1;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        if (!leaseWaitDiagnosticLogged) {
          leaseWaitDiagnosticLogged = true;
          try {
            const existing = await collection.findOne(
              { leaseKey: leaseId },
              { projection: { expiresAt: 1 } },
            );
            const expiresAt = existing?.expiresAt;
            const expiryType = expiresAt instanceof Date ? "date" : expiresAt === null ? "null" : typeof expiresAt;
            const remainingMs = expiresAt instanceof Date ? Math.round(expiresAt.getTime() - Date.now()) : null;
            console.info(
              `[${botName}] existing lease diagnostic: expiryType=${expiryType}, remainingMs=${remainingMs === null ? "unknown" : remainingMs}`,
            );
          } catch {
            console.warn(`[${botName}] existing lease diagnostic could not be read`);
          }
        }
        return false;
      }
      throw error;
    }
  };

  let acquired = false;
  try {
    while (canContinue()) {
      if (await acquire()) {
        acquired = true;
        break;
      }
      console.info(`[${botName}] polling lease is held by another instance; retrying shortly`);
      await waitForRetry(ACQUIRE_RETRY_MS, controller.signal);
    }
    if (!acquired || !canContinue()) return;
    console.info(`[${botName}] polling lease acquired`);

    let heartbeatRunning = false;
    let heartbeatTask: Promise<void> | null = null;
    const heartbeat = setInterval(() => {
      if (heartbeatRunning || !canContinue()) return;
      heartbeatRunning = true;
      heartbeatTask = (async () => {
        try {
          const now = new Date();
          const result = await collection.updateOne(
            { leaseKey: leaseId, ownerId },
            { $set: { expiresAt: new Date(now.getTime() + LEASE_MS) } },
          );
          if (result.matchedCount !== 1) {
            console.error(`[${botName}] polling lease was lost; aborting this poller`);
            controller.abort(new Error("Telegram polling lease lost"));
          }
        } catch (error) {
          console.error(`[${botName}] polling lease renewal failed; aborting this poller:`, error instanceof Error ? error.message : error);
          controller.abort(error);
        } finally {
          heartbeatRunning = false;
          heartbeatTask = null;
        }
      })();
    }, RENEW_EVERY_MS);
    heartbeat.unref();

    try {
      await run(canContinue, controller.signal);
    } finally {
      clearInterval(heartbeat);
      if (heartbeatTask) await heartbeatTask;
    }
  } finally {
    stopSignal.removeEventListener("abort", abortFromStop);
    if (acquired) {
      try {
        const released = await collection.deleteOne({ leaseKey: leaseId, ownerId });
        if (released.deletedCount === 1) {
          console.info(`[${botName}] polling lease released`);
        }
      } catch (error) {
        console.error(`[${botName}] could not release polling lease:`, error instanceof Error ? error.message : error);
      }
    }
  }
}
