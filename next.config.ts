import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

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
            value: [
              "default-src 'self'",
              // 'unsafe-inline' necessário para hidratação do Next.js; 'unsafe-eval' necessário para Stripe.js
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://vercel.live https://js.stripe.com https://www.googletagmanager.com https://www.google-analytics.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https://*.supabase.co https://lh3.googleusercontent.com https://avatars.githubusercontent.com https://www.google-analytics.com https://www.googletagmanager.com",
              "font-src 'self' data:",
              // Sentry: tunnel /monitoring = 'self'; ingest = fallback regional US/EU.
              // GA4: googletagmanager + google-analytics (+ regionais).
              "connect-src 'self' https://*.supabase.co https://generativelanguage.googleapis.com https://api.consensus.app https://api.perplexity.ai https://eutils.ncbi.nlm.nih.gov https://vercel.live https://api.stripe.com https://m.stripe.com https://q.stripe.com https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://www.google-analytics.com https://analytics.google.com https://region1.google-analytics.com https://www.googletagmanager.com",
              "media-src 'self' blob:",
              "worker-src 'self' blob:",
              "object-src 'none'",
              "frame-src 'self' https://vercel.live https://js.stripe.com https://hooks.stripe.com",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self' https://checkout.stripe.com",
              "upgrade-insecure-requests",
            ].join('; '),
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
