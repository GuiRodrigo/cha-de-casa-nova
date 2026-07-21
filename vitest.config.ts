import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "node" },
  resolve: { alias: { "server-only": new URL("./lib/__tests__/server-only-stub.ts", import.meta.url).pathname } },
});
