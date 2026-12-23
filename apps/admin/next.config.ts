import type { NextConfig } from "next";
import path from "path";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Pin the workspace root for this pnpm monorepo so Next.js doesn't
  // infer it from a stray lockfile higher up the tree.
  turbopack: {
    root: path.join(__dirname, "../.."),
  },
  transpilePackages: ["@klt-cyber/shared"],
  async redirects() {
    return [
      {
        source: "/sign-up",
        destination: "/sign-in",
        permanent: false,
      },
      // Spec 0029: themes moved from System Admin to Pastoral's Home content.
      {
        source: "/system-admin/content",
        destination: "/areas-of-service/pastoral/home-content",
        permanent: true,
      },
      // Spec 0004 (System Admin relocation, AC-5): the separate System Admin
      // area is gone. Accounts and the audit log live inside Administration,
      // behind its System Admin only route group. Query strings (the account
      // and activity filters) carry over on their own.
      {
        source: "/system-admin",
        destination: "/areas-of-service/admin",
        permanent: true,
      },
      {
        source: "/system-admin/users",
        destination: "/areas-of-service/admin/accounts",
        permanent: true,
      },
      {
        source: "/system-admin/users/:userId",
        destination: "/areas-of-service/admin/accounts/:userId",
        permanent: true,
      },
      {
        source: "/system-admin/activity",
        destination: "/areas-of-service/admin/activity",
        permanent: true,
      },
      {
        source: "/admin/devotionals",
        destination: "/areas-of-service/media/devotionals",
        permanent: true,
      },
      {
        source: "/admin/past-events",
        destination: "/areas-of-service/media/past-events",
        permanent: true,
      },
      {
        source: "/areas-of-service/admin/devotionals",
        destination: "/areas-of-service/media/devotionals",
        permanent: true,
      },
      {
        source: "/areas-of-service/admin/past-events",
        destination: "/areas-of-service/media/past-events",
        permanent: true,
      },
      {
        source: "/admin/:path+",
        destination: "/areas-of-service/admin/:path+",
        permanent: true,
      },
      {
        source: "/admin",
        destination: "/areas-of-service/admin",
        permanent: true,
      },
      {
        source: "/areas-of-service/administration/:path+",
        destination: "/areas-of-service/admin/:path+",
        permanent: true,
      },
      {
        source: "/areas-of-service/administration",
        destination: "/areas-of-service/admin",
        permanent: true,
      },
      {
        source: "/media/:path+",
        destination: "/areas-of-service/media/:path+",
        permanent: true,
      },
      {
        source: "/departments/:id",
        destination: "/areas-of-service",
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [],
    };
  },
};

// Uploads source maps during `next build` so a Sentry stack trace resolves
// to real source (AC-7). No-ops cleanly when SENTRY_AUTH_TOKEN is unset (the
// provisioning step hasn't happened yet) — never blocks a build.
export default withSentryConfig(nextConfig, {
  org: "klt-cyber",
  project: "klt-cyber-admin",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});

// Enables the OpenNext Cloudflare adapter during `next dev` so local dev sees
// the same Workers bindings/runtime as the deployed Worker. No-op in production
// builds. See spec/DEPLOYMENT.md.
initOpenNextCloudflareForDev();
