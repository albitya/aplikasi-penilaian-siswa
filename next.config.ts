import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/",
        has: [
          {
            type: "host",
            value: "guru-kartu-kontrol.vercel.app",
          },
        ],
        destination: "/guru",
      },
    ];
  },
};

export default nextConfig;
