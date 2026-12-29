import { defineConfig } from "vitest/config";

export default defineConfig({
  // Printing PDFs and starting a database are slow when the computer is busy.
  test: { testTimeout: 90_000, hookTimeout: 90_000 },
});
