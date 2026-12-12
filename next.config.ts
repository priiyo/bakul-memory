import type { NextConfig } from "next";

// Static export: the whole experience is client-side, so it can be hosted
// anywhere (Vercel, Netlify, GitHub Pages, or just a folder).
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: false,
  // Relative asset paths when the site must live inside a sub-folder (set NEXT_PUBLIC_BASE=".").
  ...(process.env.NEXT_PUBLIC_BASE === "." ? { assetPrefix: "." } : {}),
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
