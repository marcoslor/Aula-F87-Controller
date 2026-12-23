import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Its badge sits on top of the first effect.
  devIndicators: false,
  reactCompiler: true,
  redirects: async () => [{ source: '/shortcuts', destination: '/f87', permanent: true }],
};

export default nextConfig;
