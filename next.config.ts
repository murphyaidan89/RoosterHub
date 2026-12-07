import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The "Coming in phase X" pages read docs/modules at runtime, so make sure
  // the docs ship with the server bundle on Vercel.
  outputFileTracingIncludes: {
    "/**": ["./docs/modules/**/*.md", "./docs/build-plan.md"],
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
