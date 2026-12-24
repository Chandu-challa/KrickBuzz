/**
 * Public frontend configuration.
 * Only NEXT_PUBLIC_* variables are exposed to the browser.
 * Never store API secrets or database credentials here.
 */
const DEFAULT_API = "http://localhost:8000";
const DEFAULT_WS = "ws://localhost:8000";

export const config = {
  apiUrl: (process.env.NEXT_PUBLIC_API_URL || DEFAULT_API).replace(/\/+$/, ""),
  wsUrl: (process.env.NEXT_PUBLIC_WS_URL || DEFAULT_WS).replace(/\/+$/, ""),
} as const;

/**
 * Resolves the Django API base URL cleanly for both localhost and LAN dev devices
 * (e.g., testing on a phone at http://10.40.20.15:3001) without breaking SSR.
 */
export function resolveApiUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const { hostname, protocol } = window.location;
    if (hostname !== "localhost" && hostname !== "127.0.0.1") {
      return `${protocol}//${hostname}:8000`;
    }
  }
  return DEFAULT_API;
}

/**
 * Resolves the Django Channels WebSocket base URL cleanly for localhost & LAN dev.
 */
export function resolveWsUrl(): string {
  if (process.env.NEXT_PUBLIC_WS_URL) {
    return process.env.NEXT_PUBLIC_WS_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const { hostname, protocol } = window.location;
    if (hostname !== "localhost" && hostname !== "127.0.0.1") {
      const wsProto = protocol === "https:" ? "wss:" : "ws:";
      return `${wsProto}//${hostname}:8000`;
    }
  }
  return DEFAULT_WS;
}
