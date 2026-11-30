import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Ausgabe direkt ins Repo-Hauptverzeichnis, damit GitHub Pages ("main" / root) sie ausliefert.
// emptyOutDir: false, damit das Repo selbst nicht geleert wird.
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { outDir: "..", emptyOutDir: false, assetsDir: "assets", chunkSizeWarningLimit: 1500 },
  test: { globals: true, environment: "node" }
});
