import { lstatSync, readdirSync, realpathSync, rmdirSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

function emptyWindowsDist(directory: string, keepGit = false) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (keepGit && entry.name === ".git") continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (realpathSync(path) !== path) throw new Error(`Unexpected build directory target: ${path}`);
      emptyWindowsDist(path);
      rmdirSync(path);
    } else {
      unlinkSync(path);
    }
  }
}

function windowsDistCleanup(): Plugin {
  let outDir: string | undefined;
  return {
    name: "windows-dist-cleanup",
    apply: "build",
    enforce: "pre",
    config({ root, build }) {
      const project = dirname(fileURLToPath(import.meta.url));
      const base = resolve(root ?? process.cwd());
      if (
        base !== project ||
        resolve(base, build?.outDir ?? "dist") !== join(project, "dist") ||
        build?.emptyOutDir === false ||
        build?.write === false ||
        build?.rollupOptions?.output
      ) {
        return;
      }
      outDir = join(realpathSync(project), "dist");
      return { build: { emptyOutDir: false } };
    },
    renderStart: {
      order: "pre",
      handler() {
        if (!outDir) return;
        const stat = lstatSync(outDir, { throwIfNoEntry: false });
        if (!stat) return;
        if (!stat.isDirectory() || realpathSync(outDir) !== outDir) {
          throw new Error(`Unexpected build output: ${outDir}`);
        }
        emptyWindowsDist(outDir, true);
      },
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: process.platform === "win32" ? [windowsDistCleanup()] : [],
});
