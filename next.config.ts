import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev server only serves its JS bundles to "localhost" by default, so
  // opening it by LAN address or hostname breaks client-side forms. List the
  // extra origins in ALLOWED_DEV_ORIGINS (comma-separated). Production builds
  // (next start) have no such restriction.
  allowedDevOrigins: (process.env.ALLOWED_DEV_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};

export default nextConfig;
