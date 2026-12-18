import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The "Coming in phase X" pages read docs/modules at runtime, so make sure
  // the docs ship with the server bundle on Vercel.
  outputFileTracingIncludes: {
    "/**": ["./docs/modules/**/*.md", "./docs/build-plan.md"],
    // Release forms are filled from the Word templates at download time.
    "/api/templates/**": ["./public/templates/maverick-*-release.docx"],
    // Budget PDFs use the Figtree font and the M monogram.
    "/api/projects/[id]/budget/**": ["./lib/budget/assets/**"],
  },
  // Call sheet templates are uploaded through a Server Action (default limit 1 MB).
  // Vercel caps a request at 4.5 MB, so templates stay under 4 MB.
  experimental: {
    serverActions: { bodySizeLimit: "4.5mb" },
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
