import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: "/homepage", destination: "/index", permanent: true }];
  },
  async rewrites() {
    return [{ source: "/index", destination: "/homepage" }];
  },
  experimental: {
    middlewareClientMaxBodySize: "90mb",
    serverActions: {
      bodySizeLimit: "55mb"
    }
  }
};

export default nextConfig;
