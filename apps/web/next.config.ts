import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@claire/router", "@repo/ui"],
  rewrites: async () => [
    { source: "/llms.txt", destination: "/llms" },
    { source: "/llms-full.txt", destination: "/llms-full" },
  ],
};

export default nextConfig;
