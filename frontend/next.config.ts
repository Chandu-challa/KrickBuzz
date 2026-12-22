import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* Allow local network IP preview in Next.js 16 dev mode (hostname/IP only). */
  allowedDevOrigins: ["10.40.20.15", "localhost", "127.0.0.1"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
