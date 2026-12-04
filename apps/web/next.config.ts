import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (apps/web/Dockerfile).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  async rewrites() {
    return {
      fallback: [
        {
          source: "/api/:path*",
          destination: `${process.env.API_URL}/api/:path*`,
        },
      ],
    };
  },
  // As of now: Everything an API does goes through
  // the rewrite untouched: cookies, raw request bodies for
  //  webhook signatures, server-sent events as they're written,
  //  and WebSockets with the ws adapter. Two limits fail badly,
  //  with a 500 and no useful error: a request body over
  // 10 MB, and a response that takes more than 30 seconds
  //  to start, such as a call to a language model.
  // Raise them with two experimental options of Next.js: ref: https://docs.nestjs.com/recipes/nextjs
  experimental: {
    proxyClientMaxBodySize: "100mb",
    proxyTimeout: 120_000,
  },
};

export default nextConfig;
