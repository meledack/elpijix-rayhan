import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    watch: {
      ignored: ["**/android/**", "**/dist/**"],
    },
  },
  optimizeDeps: {
    // Only scan the real app entry; the Capacitor-synced copy under android/
    // contains a built index.html that must not feed Vite's dep scanner.
    entries: ["index.html"],
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
  },
  build: {
    target: "es2020",
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three", "@react-three/fiber", "@react-three/drei"],
          charts: ["recharts"],
          motion: ["framer-motion"],
          vendor: ["react", "react-dom", "@tanstack/react-query", "zustand", "axios"],
        },
      },
    },
  },
});
