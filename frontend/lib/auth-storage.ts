import type { AuthUser } from "@/services/auth";

export interface AuthSession {
  token: string;
  refresh?: string;
  user: AuthUser;
}

const SESSION_KEY = "krikbuzz-auth-session";
const listeners = new Set<() => void>();

// Cached snapshot keeps referential stability for React 19 useSyncExternalStore.
let cachedRaw: string | null = null;
let cachedSession: AuthSession | null = null;

function notify() {
  cachedRaw = null;
  cachedSession = null;
  listeners.forEach((cb) => cb());
}

export function saveAuthSession(session: AuthSession, remember = true): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(session);
  if (remember) {
    window.localStorage.setItem(SESSION_KEY, serialized);
    window.sessionStorage.removeItem(SESSION_KEY);
  } else {
    window.sessionStorage.setItem(SESSION_KEY, serialized);
    window.localStorage.removeItem(SESSION_KEY);
  }
  cachedRaw = serialized;
  cachedSession = session;
  listeners.forEach((cb) => cb());
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
  window.sessionStorage.removeItem(SESSION_KEY);
  notify();
}

export function readAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(SESSION_KEY) ??
      window.sessionStorage.getItem(SESSION_KEY);
    if (raw === cachedRaw) return cachedSession;
    cachedRaw = raw;
    if (!raw) {
      cachedSession = null;
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    cachedSession =
      parsed && typeof parsed.token === "string" && parsed.user
        ? (parsed as AuthSession)
        : null;
    return cachedSession;
  } catch {
    cachedRaw = null;
    cachedSession = null;
    return null;
  }
}

export function subscribeAuthSession(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === SESSION_KEY) {
      cachedRaw = null;
      cachedSession = null;
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}
