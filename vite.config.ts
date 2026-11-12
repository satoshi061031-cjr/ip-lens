import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/postcss";
import { defineConfig } from "vite";
import vinext from "vinext";

// Official Vinext App Router integration: RSC runs in the Workers runtime.
// Vinext registers the React and RSC plugins; do not register them a second time.
export default defineConfig({
  css: { postcss: { plugins: [tailwindcss()] } },
  plugins: [
    vinext(),
    cloudflare({
      viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
      inspectorPort: false,
    }),
  ],
});
