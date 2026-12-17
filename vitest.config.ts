// Single test configuration for the whole monorepo.
// Each package keeps its tests in its own `test/` folder.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
  },
});
