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
    await collection.dropIndex("phone_1");
  }
  await collection.createIndex({ phone: 1 }, { unique: true, sparse: true, name: "phone_1" });
}

export async function connectDB(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not defined in .env");
  await mongoose.connect(uri);
  await ensureOptionalPhoneIndex();
  console.log("MongoDB connected successfully!");
}
