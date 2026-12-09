import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Tests use recorded fixtures only. Nothing in the suite may open a network connection.
    testTimeout: 5000,
  },
});
