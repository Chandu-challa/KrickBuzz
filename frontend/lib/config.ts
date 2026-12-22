/**
 * Public frontend configuration.
 * Only NEXT_PUBLIC_* variables are exposed to the browser.
 * Never store API secrets or database credentials here.
 */
export const config = {
  apiUrl: (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(
    /\/+$/,
    ""
  ),
  wsUrl: (process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000").replace(
    /\/+$/,
    ""
  ),
} as const;
