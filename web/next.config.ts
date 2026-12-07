import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The séance reads the full corpus from disk, and the share images read fonts and art;
  // make sure they ship with the functions that need them.
  outputFileTracingIncludes: {
    '/api/**': ['./corpus/**/*', './assets/fonts/*', './public/art/grave-card.jpg'],
    '/necropolis-icon.png': ['./assets/fonts/*', './public/art/grave-card.jpg'],
  },
  partialPrefetching: true,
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
