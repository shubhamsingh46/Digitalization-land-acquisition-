import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: "127.0.0.1",
    // Allow local API instances on a non-default port when 4000 is occupied.
    proxy: {
      "/api": process.env.API_PROXY_TARGET ?? "http://127.0.0.1:4000",
      "/socket.io": {
        target: process.env.API_PROXY_TARGET ?? "http://127.0.0.1:4000",
        ws: true,
      },
    },
  },
});
