import { defineConfig } from "vite";
import solidPlugin from "vite-plugin-solid";
import tsconfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { reportForge } from "../report-forge/vite.ts";

export default defineConfig({
  plugins: [solidPlugin(), tsconfigPaths(), tailwindcss(), reportForge()],
  resolve: {
    // Single-copy the Yjs family so `instanceof` checks (yjs "already imported"
    // guard, y-protocols Awareness) work; the yjs alias below also collapses
    // lib/'s copy into the client's.
    dedupe: ["yjs", "y-protocols", "y-codemirror.next", "lib0"],
    alias: {
      "@timroberton/panther": path.resolve(__dirname, "../panther/mod.ui.ts"),
      // Every CodeMirror package is here, because one that tsconfig's paths
      // resolve instead is served as a raw file. The browser keeps a raw file
      // for a year, so after a re-optimize it still loads the old
      // @codemirror/state beside the new one, and every editor throws
      // "Unrecognized extension value".
      codemirror: path.resolve(__dirname, "node_modules/codemirror"),
      "@codemirror/autocomplete": path.resolve(
        __dirname,
        "node_modules/@codemirror/autocomplete",
      ),
      "@codemirror/commands": path.resolve(
        __dirname,
        "node_modules/@codemirror/commands",
      ),
      "@codemirror/lang-markdown": path.resolve(
        __dirname,
        "node_modules/@codemirror/lang-markdown",
      ),
      "@codemirror/language": path.resolve(
        __dirname,
        "node_modules/@codemirror/language",
      ),
      "@codemirror/lint": path.resolve(
        __dirname,
        "node_modules/@codemirror/lint",
      ),
      "@codemirror/merge": path.resolve(
        __dirname,
        "node_modules/@codemirror/merge",
      ),
      "@codemirror/search": path.resolve(
        __dirname,
        "node_modules/@codemirror/search",
      ),
      "@codemirror/state": path.resolve(
        __dirname,
        "node_modules/@codemirror/state",
      ),
      "@codemirror/view": path.resolve(
        __dirname,
        "node_modules/@codemirror/view",
      ),
      "@lezer/highlight": path.resolve(
        __dirname,
        "node_modules/@lezer/highlight",
      ),
      "y-codemirror.next": path.resolve(
        __dirname,
        "node_modules/y-codemirror.next",
      ),
      "solid-js": path.resolve(__dirname, "node_modules/solid-js"),
      "@solidjs/router": path.resolve(
        __dirname,
        "node_modules/@solidjs/router",
      ),
      sortablejs: path.resolve(__dirname, "node_modules/sortablejs"),
      "markdown-it": path.resolve(__dirname, "node_modules/markdown-it"),
      docx: path.resolve(__dirname, "node_modules/docx"),
      jspdf: path.resolve(__dirname, "node_modules/jspdf"),
      papaparse: path.resolve(__dirname, "node_modules/papaparse"),
      zod: path.resolve(__dirname, "node_modules/zod"),
      "@lezer/common": path.resolve(__dirname, "node_modules/@lezer/common"),
      "@lezer/html": path.resolve(__dirname, "node_modules/@lezer/html"),
      yjs: path.resolve(__dirname, "node_modules/yjs"),
      "fractional-indexing": path.resolve(
        __dirname,
        "node_modules/fractional-indexing",
      ),
      "idb-keyval": path.resolve(__dirname, "node_modules/idb-keyval"),
      "@anthropic-ai/sdk": path.resolve(
        __dirname,
        "node_modules/@anthropic-ai/sdk",
      ),
      pptxgenjs: path.resolve(__dirname, "node_modules/pptxgenjs"),
    },
  },
  server: {
    port: 3000,
  },
  optimizeDeps: {
    include: [
      "@uppy/tus",
      "@uppy/core",
      "@uppy/dashboard",
      "@uppy/xhr-upload",
      "pptxgenjs",
      "jszip",
      // The CodeMirror/Lezer family is reached through lib/ and the report
      // editor, which the dev server only transforms when a report opens. A
      // dep DISCOVERED at that moment forces a mid-session re-optimize; the
      // chunk hashes change under the already-loaded modules and the mixed
      // graph throws "Cannot access 'X' before initialization". Pre-bundle
      // them at startup so discovery can never happen mid-session.
      "@codemirror/language",
      "@lezer/common",
      "@lezer/html",
      "@lezer/highlight",
    ],
  },
  build: {
    target: "esnext",
    sourcemap: false,
  },
});
