import { createHash } from "node:crypto";
import cors from "cors";
import express, { type Request, type Response } from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.js";
import { apiLimiter } from "./middlewares/rateLimit.js";
import { requestLogger } from "./middlewares/requestLogger.js";
import { loadBalancerProxy } from "./middlewares/loadBalancer.js";
import { apiRouter } from "./routes/index.js";
import { mcpRouter, pluginRouter } from "./routes/plugin.routes.js";
import { verifyPeerHealthRequest } from "./utils/peer-health.js";

const EXTRA_ORIGINS = ["https://rjrbyjtj-creator.github.io"];
// Tauri v2 desktop WebView origins (Windows and macOS/Linux).
const DESKTOP_ORIGINS = new Set(["http://tauri.localhost", "tauri://localhost"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const clusterFingerprint = createHash("sha256")
  .update(env.MONGODB_URI + "|" + env.TURSO_DATABASE_URL + "|" + env.JWT_SECRET)
  .digest("hex")
  .slice(0, 16);

function isAllowedOrigin(origin: string): boolean {
  if (DESKTOP_ORIGINS.has(origin)) return true;
  if (EXTRA_ORIGINS.includes(origin)) return true;
  if (env.clientOrigins.includes(origin)) return true;
  if (env.isProduction) return false;
  if (origin === "null") return true;

  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:") && LOCAL_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (env.TRUST_PROXY > 0) app.set("trust proxy", env.TRUST_PROXY);

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({
    origin(origin, callback) {
      const allowed = !origin || isAllowedOrigin(origin);
      if (!allowed) {
        console.warn("CORS blocked origin:", origin, "| allowed:", [...EXTRA_ORIGINS, ...env.clientOrigins]);
      }
      callback(null, allowed);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-File-Name"],
    maxAge: 600,
  }));

  app.use(requestLogger);
  app.use(express.json({ limit: "8mb" }));
  // Public liveness response intentionally exposes no deployment or secret-derived metadata.
  app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  // Public, read-only MCP connector for ChatGPT plus a small website test API.
  app.use("/mcp", mcpRouter);
  app.use("/plugin", pluginRouter);

  // Authenticated peer-only health check; sensitive cluster metadata never appears on public /health.
  app.get("/internal/peer-health", (req: Request, res: Response) => {
    const valid = verifyPeerHealthRequest(
      env.JWT_SECRET,
      req.get("x-madar-peer-timestamp"),
      req.get("x-madar-peer-signature"),
    );
    if (!valid) {
      res.status(404).json({ status: "not_found" });
      return;
    }
    res.json({ status: "ok", role: env.BACKEND_ROLE, clusterFingerprint });
  });

  // Route each API request to one node only; the peer skips re-routing.
  app.use("/api", loadBalancerProxy);
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    next();
  }, apiLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
