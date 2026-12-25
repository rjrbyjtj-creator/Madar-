import express, { Router } from "express";
import {
  chatWithAI,
  getAdvisorConversation,
  getAIJob,
  streamAIActivity,
  uploadChatDocument,
  getChatAttachment,
  deleteConversation,
  getConversation,
  listConversations,
  renameConversation,
  toggleConversationPin,
} from "../controllers/ai.controller.js";
import { getSharedConversation, createConversationShare } from "../controllers/share.controller.js";
import { synthesizeSpeech } from "../controllers/speech.controller.js";
import { renderExamPaper } from "../controllers/exam-paper.controller.js";
import { getAIModelStatus, getCoarenaModels } from "../controllers/ai-model-status.controller.js";
import { createLiveToken, saveVoiceTurn, heartbeatLiveSession, closeLiveSession } from "../controllers/live.controller.js";
import { requireAuth } from "../middlewares/auth.js";
import { getAdvisorRecords, createAdvisorRecord } from "../controllers/advisor-memory.controller.js";
import { listLibraryExams, getLibraryExam, saveLibraryExamProgress } from "../controllers/exam-library.controller.js";
import { aiChatLimiter, aiSpeechLimiter, aiLiveTokenLimiter, aiVoiceTurnLimiter, aiLiveSessionLimiter } from "../middlewares/rateLimit.js";

export const aiRouter = Router();

aiRouter.get("/conversations/shared/:token", getSharedConversation);
aiRouter.get("/model-status", requireAuth, getAIModelStatus);
aiRouter.get("/coarena/models", requireAuth, getCoarenaModels);
aiRouter.get("/attachments/:id", requireAuth, getChatAttachment);
aiRouter.get("/jobs/:id", requireAuth, getAIJob);
aiRouter.get("/activity/:id", requireAuth, streamAIActivity);
aiRouter.get("/conversations", requireAuth, listConversations);
aiRouter.get("/advisor/conversation", requireAuth, getAdvisorConversation);
aiRouter.get("/advisor/records", requireAuth, getAdvisorRecords);
aiRouter.get("/exams", requireAuth, listLibraryExams);
aiRouter.get("/exams/:id", requireAuth, getLibraryExam);
aiRouter.patch("/exams/:id/progress", requireAuth, saveLibraryExamProgress);
aiRouter.post("/advisor/records", requireAuth, aiChatLimiter, createAdvisorRecord);
aiRouter.get("/conversations/:id", requireAuth, getConversation);
aiRouter.delete("/conversations/:id", requireAuth, deleteConversation);
aiRouter.post("/conversations/:id/title", requireAuth, renameConversation);
aiRouter.post("/conversations/:id/pin", requireAuth, toggleConversationPin);
aiRouter.post("/conversations/:id/share", requireAuth, createConversationShare);
aiRouter.post("/documents", requireAuth, aiChatLimiter, express.raw({ type: ["application/pdf", "image/jpeg", "image/png", "image/webp"], limit: "15mb" }), uploadChatDocument);
aiRouter.post("/chat", requireAuth, aiChatLimiter, chatWithAI);
aiRouter.post("/exams/render", requireAuth, aiChatLimiter, express.json({ limit: "256kb" }), renderExamPaper);
aiRouter.post("/speech", requireAuth, aiSpeechLimiter, synthesizeSpeech);
aiRouter.post("/voice/token", requireAuth, aiLiveTokenLimiter, createLiveToken);
aiRouter.post("/voice/session/heartbeat", requireAuth, aiLiveSessionLimiter, heartbeatLiveSession);
aiRouter.post("/voice/session/close", requireAuth, aiLiveSessionLimiter, closeLiveSession);
aiRouter.post("/voice/turn", requireAuth, aiVoiceTurnLimiter, saveVoiceTurn);
