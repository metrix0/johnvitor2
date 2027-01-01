import { defineConfig } from "astro/config";
export default defineConfig({
  site: "https://johnvitor.com",
  build: { format: "file" },
  compressHTML: false,
  devToolbar: { enabled: false },
});
