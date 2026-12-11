import { existsSync, readdirSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

/** Le site est servi par GitHub Pages sous /parfums/. */
const base = process.env.BASE_PATH ?? "/parfums/";

/** Flacons réellement présents dans public/images : les autres ont un visuel de remplacement. */
const dossierImages = "public/images";
const images = existsSync(dossierImages)
  ? readdirSync(dossierImages)
      .filter((f) => f.endsWith(".webp"))
      .map((f) => f.replace(/\.webp$/, ""))
  : [];

export default defineConfig({
  base,
  define: { __IMAGES__: JSON.stringify(images) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/*.png", "icons/*.svg"],
      manifest: {
        name: "Olfactothèque",
        short_name: "Olfactothèque",
        description: "Ma collection de parfums : que porter aujourd'hui, et avec quoi le superposer.",
        lang: "fr",
        display: "standalone",
        orientation: "portrait",
        background_color: "#120e0b",
        theme_color: "#120e0b",
        start_url: ".",
        scope: ".",
        icons: [
          { src: "icons/icone-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icone-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icone-masque-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,woff2,webp,png,svg}"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: { include: ["tests/**/*.test.ts"] },
});
