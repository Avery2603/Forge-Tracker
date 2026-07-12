import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// IMPORTANT: if you deploy to https://<username>.github.io/<repo-name>/
// (a normal project repo, not a <username>.github.io repo), set `base` to
// "/<repo-name>/" below. If your repo IS named <username>.github.io, leave
// this as "/".
export default defineConfig({
  plugins: [react()],
  base: "/forge-tracker/",
});
