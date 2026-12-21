import { createHash } from "node:crypto";
import mongoose from "mongoose";
import type { Store } from "express-rate-limit";

/**
 * Shared, atomic rate-limit counters for the Render and Railway instances.
 * Counter IDs are hashed so client IPs are not stored in plaintext.
 */
export class MongoRateLimitStore implements Store {
  private windowMs = 0;
  private indexesReady: Promise<string> | null = null;

  constructor(private readonly scope: string) {}

  init(options: { windowMs: number }): void {
    this.windowMs = options.windowMs;
  }

  private get collection() {
    const db = mongoose.connection.db;
    if (!db) throw new Error("MongoDB is not connected; shared rate limiting is unavailable.");
    return db.collection<any>("rate_limit_counters");
  }

  private async ensureIndexes(): Promise<void> {
    this.indexesReady ??= this.collection
      .createIndex({ resetAt: 1 }, { expireAfterSeconds: 0, name: "rate_limit_reset_ttl" })
      .catch((error) => {
        this.indexesReady = null;
        throw error;
      });
    await this.indexesReady;
  }

  private documentId(key: string): string {
    return createHash("sha256").update(this.scope).update(":").update(key).digest("hex");
  }

  async increment(key: string): Promise<{ totalHits: number; resetTime: Date }> {
    if (!this.windowMs) throw new Error("Rate-limit store was not initialized.");
    await this.ensureIndexes();

    const now = new Date();
    const nextResetAt = new Date(now.getTime() + this.windowMs);
    const expired = { $lte: [{ $ifNull: ["$resetAt", new Date(0)] }, now] };
    const filter = { _id: this.documentId(key) };
    const update = [{
      $set: {
        scope: this.scope,
        hits: {
          $cond: [
            expired,
            1,
            { $add: [{ $ifNull: ["$hits", 0] }, 1] },
          ],
        },
        resetAt: { $cond: [expired, nextResetAt, "$resetAt"] },
      },
    }];
    let result;
    try {
      result = await this.collection.findOneAndUpdate(
        filter,
        update,
        { upsert: true, returnDocument: "after" },
      );
    } catch (error) {
      // Two backend nodes may race to create the same first counter document.
      // The unique _id lets one win; retry the atomic update against that document.
      if ((error as { code?: number }).code !== 11000) throw error;
      result = await this.collection.findOneAndUpdate(
        filter,
        update,
        { upsert: false, returnDocument: "after" },
      );
    }

    const document = (result as any)?.value ?? result;
    return {
      totalHits: Number(document?.hits ?? 1),
      resetTime: new Date(document?.resetAt ?? nextResetAt),
    };
  }

  async decrement(key: string): Promise<void> {
    await this.collection.updateOne(
      { _id: this.documentId(key), resetAt: { $gt: new Date() }, hits: { $gt: 0 } },
      { $inc: { hits: -1 } },
    );
  }

  async resetKey(key: string): Promise<void> {
    await this.collection.deleteOne({ _id: this.documentId(key) });
  }

  async resetAll(): Promise<void> {
    await this.collection.deleteMany({ scope: this.scope });
  }
}
