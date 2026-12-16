import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // THROWAWAY (chrome-spike). @sparticuz/chromium reads its compressed browser from ./bin at run time,
  // which Next's file tracing cannot see, so ship the folder with this route's function.
  outputFileTracingIncludes: {
    '/api/spike/chrome-pdf': ['./node_modules/@sparticuz/chromium/bin/**/*'],
  },
};

export default nextConfig;
