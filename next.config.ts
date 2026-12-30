import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import { buildContentSecurityPolicy } from "./src/lib/security/csp";

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: true },
  productionBrowserSourceMaps: false,

  experimental: {
    serverActions: {
      /** Alinhado ao upload de áudio + exames (FormData); rotas /api também dependem dos limites da Vercel. */
      bodySizeLimit: "40mb",
    },
    /** Corpo grande em rotas com middleware/proxy (ex.: `/api/evolution`). Next 16+: preferir a `proxyClientMaxBodySize`. */
    proxyClientMaxBodySize: "40mb",
    webpackBuildWorker: true,
  },

  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=(self), usb=()' },
          {
            key: 'Content-Security-Policy',
            value: buildContentSecurityPolicy({
              isDev: process.env.NODE_ENV === 'development',
            }),
          },
        ],
      },
    ];
  },
};

const sentryOptions = {
  org: process.env.SENTRY_ORG || "",
  project: process.env.SENTRY_PROJECT || "",
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: "/monitoring",
  hideSourceMaps: true,
};

const enableSentry =
  Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN) &&
  (process.env.NODE_ENV === "production" || process.env.SENTRY_ENABLE_DEV === "true");

export default enableSentry
  ? withSentryConfig(nextConfig, sentryOptions)
  : nextConfig;
