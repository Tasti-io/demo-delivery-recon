/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { vercelApi } from "./dev/vite-api.ts";

// No server environment variables: the functions read nothing but the request and the clock.
export default defineConfig({
  plugins: [react(), tailwindcss(), vercelApi()],
  server: { port: 3040 },
  preview: { port: 4173 },
  build: { target: "es2022", sourcemap: true },
  test: {
    include: ["src/**/*.test.ts", "server/**/*.test.ts", "api/**/*.test.ts"],
    environment: "node",
  },
});
