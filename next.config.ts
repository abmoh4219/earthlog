import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Cesium's static assets (workers, textures, star map) are copied to
  // public/cesium by scripts/copy-cesium-assets.ts; the client sets
  // window.CESIUM_BASE_URL to point at them before Cesium loads.
  poweredByHeader: false,
  // One static page plays every embedded film; the address in the browser stays.
  rewrites: async () => [
    { source: "/embed/:date(\\d{4}-\\d{2}-\\d{2})/:slug([a-z0-9-]+)", destination: "/embed" },
  ],
  // Every page is made at build time, so no server function ever reads these. Without this,
  // Next packs all of public/ (57 MB) and the image library with each page's function.
  outputFileTracingExcludes: {
    "/*": [
      "./public/**/*",
      "./node_modules/.pnpm/@img*/**/*",
      "./node_modules/.pnpm/sharp@*/**/*",
      "./node_modules/.pnpm/geist@*/**/*",
    ],
  },
};

export default nextConfig;
