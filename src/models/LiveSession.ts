import mongoose from "mongoose";

const { Schema } = mongoose;

const liveSessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: {
      type: String,
      enum: ["issued", "active", "ended"],
      default: "issued",
      required: true,
      index: true,
    },
    tokenExpiresAt: { type: Date, required: true },
    startExpiresAt: { type: Date, required: true },
    startedAt: { type: Date, default: null },
    lastHeartbeatAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    durationMs: { type: Number, default: 0, min: 0 },
    turnCount: { type: Number, default: 0, min: 0 },
    lastTurnAt: { type: Date, default: null },
    purgeAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);

// Keep short-lived session metadata for diagnostics, then let MongoDB clean it up.
liveSessionSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0, name: "live_session_purge_ttl" });
liveSessionSchema.index({ user: 1, createdAt: -1 }, { name: "live_session_user_created" });
liveSessionSchema.index({ user: 1, createdAt: 1, status: 1 }, { name: "live_session_usage_daily" });

export const LiveSession =
  mongoose.models.LiveSession ?? mongoose.model("LiveSession", liveSessionSchema);
