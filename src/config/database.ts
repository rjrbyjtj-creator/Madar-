import mongoose from "mongoose";
import { setServers } from "node:dns";

// Set custom DNS servers for Node.js
setServers(["1.1.1.1", "8.8.8.8"]);

async function ensureOptionalPhoneIndex(): Promise<void> {
  const collection = mongoose.connection.db?.collection("users");
  if (!collection) return;
  const indexes = await collection.listIndexes().toArray();
  const phoneIndex = indexes.find((index) => index.name === "phone_1");
  // Legacy accounts keep their phone values. Replace only the index definition
  // so multiple new email-only accounts can omit phone without touching user data.
  if (phoneIndex?.unique && !phoneIndex.sparse) {
    try {
      await collection.dropIndex("phone_1");
    } catch (error) {
      // The peer node may have completed the same one-time migration concurrently.
      if ((error as { code?: number }).code !== 27) throw error;
    }
  }
  await collection.createIndex({ phone: 1 }, { unique: true, sparse: true, name: "phone_1" });
}

async function ensureLiveSessionIndexes(): Promise<void> {
  const collection = mongoose.connection.db?.collection("livesessions");
  if (!collection) throw new Error("MongoDB collection for LiveSession is unavailable");
  await collection.createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0, name: "live_session_purge_ttl" });
  await collection.createIndex({ user: 1, createdAt: -1 }, { name: "live_session_user_created" });
  console.log("[LIVE_SESSION] TTL and daily-usage indexes ensured");
}

export async function connectDB(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not defined in .env");
  await mongoose.connect(uri);
  await ensureOptionalPhoneIndex();
  await ensureLiveSessionIndexes();
  console.log("MongoDB connected successfully!");
}
