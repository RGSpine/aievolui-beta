import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb', // Aumenta o limite para permitir uploads de áudio maiores
    },
  },
};

export default nextConfig;
