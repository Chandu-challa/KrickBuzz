"use client";

import { useEffect, useState } from "react";
import { config } from "@/lib/config";
import { checkBackendHealth } from "@/services/api";

type StatusState =
  | { state: "checking" }
  | { state: "ok"; status: string }
  | { state: "error"; message: string };

export function HealthStatusCard() {
  const [result, setResult] = useState<StatusState>({ state: "checking" });

  useEffect(() => {
    let active = true;
    checkBackendHealth()
      .then((data) => {
        if (active) setResult({ state: "ok", status: data.status });
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error ? err.message : "Could not reach backend API";
        setResult({ state: "error", message });
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="w-full max-w-md rounded-xl border border-[#263B52] bg-[#11243A] p-6 text-left">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#74869B]">
          Backend API Health
        </span>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
            result.state === "ok"
              ? "bg-[#00D68F]/15 text-[#00D68F]"
              : result.state === "error"
                ? "bg-[#FF5364]/15 text-[#FF5364]"
                : "bg-[#F5B942]/15 text-[#F5B942]"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              result.state === "ok"
                ? "bg-[#00D68F]"
                : result.state === "error"
                  ? "bg-[#FF5364]"
                  : "bg-[#F5B942]"
            }`}
          />
          {result.state === "ok"
            ? `status: "${result.status}"`
            : result.state === "error"
              ? "unreachable"
              : "checking..."}
        </span>
      </div>

      <p className="mt-4 font-mono text-xs text-[#A9B8CA]">
        GET {config.apiUrl}/api/health
      </p>

      {result.state === "error" && (
        <p className="mt-2 text-xs text-[#FF5364]">
          {result.message} — start the Django server to verify live CORS
          connectivity.
        </p>
      )}
    </div>
  );
}
