import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.{idea,git,cache,output,temp}/**",
      "./src/__fixtures__/dataFix.integration.test.ts",
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      exclude: ["**/build/**", "**/node_modules/**"],
    },
    include: ["./**/*.test.ts"],
    watch: false,
    silent: false,
    restoreMocks: true,
  },
});

// Set default timezone for tests to UTC to avoid timezone-related test failures
process.env.TZ = "UTC";
