import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_HOSTED_DEMO: process.env.VERCEL === '1' || process.env.MESSMATE_HOSTED_TEST === '1' ? '1' : '0' },
  // OAuth callbacks carry a short-lived authorization code in the query string.
  logging: { incomingRequests: { ignore: [/\/api\/swiggy/] } },
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
