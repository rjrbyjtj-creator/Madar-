export type AIActivityState = "search" | "read" | "files" | "code" | "run" | "data" | "image" | "translate" | "tool";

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
  };
  sessions.set(activityId, session);
  return session;
}

function broadcast(session: ActivitySession, event: ActivityEvent): void {
  if (session.finished && event.type !== "done") return;
  if (event.type === "activity") {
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
