import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @sparticuz/chromium reads its compressed browser from ./bin at run time, which Next's file tracing cannot see.
  // Without this every PDF call fails with "…/@sparticuz/chromium/bin does not exist" (found in the chrome spike).
  // Keys are the routes that print the weekly-report PDFs (weekly-report tickets report-cron and report-admin-test).
  outputFileTracingIncludes: {
    '/api/naale/cron/weekly-report': ['./node_modules/@sparticuz/chromium/bin/**/*'],
    '/api/naale/cron/weekly-report-copy': ['./node_modules/@sparticuz/chromium/bin/**/*'],
    '/api/naale/admin/weekly-report/test': ['./node_modules/@sparticuz/chromium/bin/**/*'],
  },
};

export default nextConfig;
