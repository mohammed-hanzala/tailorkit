import type { NextConfig } from "next";

const config: NextConfig = {
  // These load native files or workers at runtime, so they can't be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pdfjs-dist", "pg", "playwright"],
};

export default config;
