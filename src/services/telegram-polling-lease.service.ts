import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";

const LEASE_MS = 90_000;
const RENEW_EVERY_MS = 20_000;

type LeaseDocument = {
  _id: string;
  ownerId: string;
  expiresAt: Date;
};

/** Prevent overlapping deployments from polling the same Telegram bot simultaneously. */
export async function withTelegramPollingLease(
  botToken: string,
  botName: string,
  run: (canContinue: () => boolean) => Promise<void>,
  isRunning: () => boolean,
): Promise<boolean> {
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB must be connected before Telegram polling starts.");

  const collection = db.collection<LeaseDocument>("service_leases");
  const leaseId = "telegram-poll:" + createHash("sha256").update(botToken).digest("hex");
  const ownerId = randomUUID();

  const acquire = async (): Promise<boolean> => {
    const now = new Date();
    try {
      const result = await collection.updateOne(
        { _id: leaseId, $or: [{ ownerId }, { expiresAt: { $lte: now } }] },
        { $set: { ownerId, expiresAt: new Date(now.getTime() + LEASE_MS) } },
        { upsert: true },
      );
      return result.matchedCount === 1 || result.upsertedCount === 1;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }
  };

  if (!(await acquire())) {
    console.info(`[${botName}] polling lease is held by another instance; skipping this replica`);
    return false;
  }

  let leaseLost = false;
  let heartbeatRunning = false;
  const heartbeat = setInterval(async () => {
    if (heartbeatRunning || leaseLost) return;
    heartbeatRunning = true;
    try {
      const now = new Date();
      const result = await collection.updateOne(
        { _id: leaseId, ownerId },
        { $set: { expiresAt: new Date(now.getTime() + LEASE_MS) } },
      );
      if (result.matchedCount !== 1) {
        leaseLost = true;
        console.error(`[${botName}] polling lease was lost; stopping this poller`);
      }
    } catch (error) {
      leaseLost = true;
      console.error(`[${botName}] polling lease renewal failed; stopping this poller:`, error instanceof Error ? error.message : error);
    } finally {
      heartbeatRunning = false;
    }
  }, RENEW_EVERY_MS);
  heartbeat.unref();

  try {
    await run(() => !leaseLost && isRunning());
    return true;
  } finally {
    clearInterval(heartbeat);
    try {
      await collection.deleteOne({ _id: leaseId, ownerId });
    } catch (error) {
      console.error(`[${botName}] could not release polling lease:`, error instanceof Error ? error.message : error);
    }
  }
}
