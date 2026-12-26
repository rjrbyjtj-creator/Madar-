export type AIActivityState = "search" | "read" | "files" | "code" | "run" | "data" | "image" | "translate" | "analyze" | "write" | "tool";

export type AIActivityStep = {
  state: AIActivityState;
  label: string;
};

type ActivityEvent =
  | { type: "ready" }
  | { type: "activity"; data: AIActivityStep }
  | { type: "done" };

type ActivitySession = {
  userId: string;
  listeners: Set<(event: ActivityEvent) => void>;
  history: ActivityEvent[];
  finished: boolean;
  lastActivityKey: string;
};

const sessions = new Map<string, ActivitySession>();

function getOrCreateSession(activityId: string, userId: string): ActivitySession | null {
  const existing = sessions.get(activityId);
  if (existing) return existing.userId === userId ? existing : null;
  const session: ActivitySession = {
    userId,
    listeners: new Set(),
    history: [],
    finished: false,
    lastActivityKey: "",
  };
  sessions.set(activityId, session);
  return session;
}

function broadcast(session: ActivitySession, event: ActivityEvent): void {
  if (session.finished && event.type !== "done") return;
  if (event.type === "activity") {
    const key = normalizeActivityKey(event.data);
    if (key === session.lastActivityKey) return;
    session.lastActivityKey = key;
    session.history.push(event);
    if (session.history.length > 30) session.history.shift();
  }
  for (const listener of session.listeners) listener(event);
}

export function publishAIActivity(
  activityId: string | undefined,
  userId: string,
  step: AIActivityStep,
): void {
  if (!activityId) return;
  const session = getOrCreateSession(activityId, userId);
  if (!session) return;
  broadcast(session, { type: "activity", data: step });
}

export function finishAIActivity(activityId: string | undefined, userId: string): void {
  if (!activityId) return;
  const session = getOrCreateSession(activityId, userId);
  if (!session || session.finished) return;
  session.finished = true;
  broadcast(session, { type: "done" });
  setTimeout(() => {
    if (sessions.get(activityId) === session) sessions.delete(activityId);
  }, 60_000).unref?.();
}

export function subscribeAIActivity(
  activityId: string,
  userId: string,
  listener: (event: ActivityEvent) => void,
): (() => void) | null {
  const session = getOrCreateSession(activityId, userId);
  if (!session) return null;

  listener({ type: "ready" });
  for (const event of session.history) listener(event);
  if (session.finished) {
    listener({ type: "done" });
    return () => undefined;
  }

  session.listeners.add(listener);
  return () => session.listeners.delete(listener);
}

function normalizeActivityKey(step: AIActivityStep): string {
  return (step.state + ":" + step.label)
    .normalize("NFKC")
    .replace(/[\u200c\u200f\u200e]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("fa");
}

export function assistantToolActivity(toolName: string, rawArgs: unknown): AIActivityStep {
  const args = rawArgs && typeof rawArgs === "object" ? rawArgs as Record<string, unknown> : {};
  const supplied = typeof args.activity === "string" ? args.activity.trim() : "";
  const label = supplied.replace(/\s+/g, " ").slice(0, 110);
  const fallback = plannerToolActivity(toolName);
  if (label.length >= 4) return { ...fallback, label };
  const detail = typeof args.query === "string" ? args.query
    : typeof args.url === "string" ? args.url
    : typeof args.title === "string" ? args.title
    : "";
  if (toolName === "web_search" && detail) return { state: "search", label: "در حال جست‌وجوی وب درباره «" + detail.slice(0, 65) + "»" };
  if (toolName === "web_fetch" && detail) return { state: "read", label: "در حال بررسی محتوای صفحه وب" };
  return fallback;
}

export function plannerToolActivity(toolName: string): AIActivityStep {
  switch (toolName) {
    case "get_my_plans":
      return { state: "data", label: "در حال خواندن برنامه ذخیره‌شده" };
    case "propose_plan":
      return { state: "tool", label: "در حال آماده‌سازی پیش‌نویس برنامه" };
    case "propose_delete_plans":
      return { state: "tool", label: "در حال آماده‌سازی پیشنهاد حذف برنامه" };
    case "propose_orbit_action":
      return { state: "tool", label: "در حال آماده‌سازی پیشنهاد اقدام" };
    default:
      return { state: "tool", label: "در حال اجرای ابزار" };
  }
}
