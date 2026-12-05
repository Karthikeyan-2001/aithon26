import type { NextConfig } from "next";

// cacheComponents is deliberately off (see PLAN.md §5): every data read is dynamic,
// and route handlers start with `await connection()`.
const nextConfig: NextConfig = {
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
