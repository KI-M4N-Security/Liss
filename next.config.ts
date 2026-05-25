import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  allowedDevOrigins: ['nonstereotypic-vada-untabled.ngrok-free.dev'],
};

export default nextConfig;
