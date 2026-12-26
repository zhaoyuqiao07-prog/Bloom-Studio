import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const ROOT = import.meta.dirname;
const OUT_DIR = 'dist-static';

/**
 * Inlines every emitted JS/CSS asset and the favicon into a single index.html
 * so the result can be dropped straight onto Netlify (or opened via file://).
 */
function singleFileHtml(): Plugin {
  return {
    name: 'bloom-single-file-html',
    enforce: 'post',
    closeBundle() {
      const outDir = path.resolve(ROOT, OUT_DIR);
      const htmlPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(htmlPath)) return;
      let html = fs.readFileSync(htmlPath, 'utf8');

      html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_m, href: string) => {
        const file = path.join(outDir, href.replace(/^\//, ''));
        const css = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
        return `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`;
      });

      html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_m, src: string) => {
        const file = path.join(outDir, src.replace(/^\//, ''));
        const js = fs.readFileSync(file, 'utf8');
        return `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`;
      });

      const favicon = path.resolve(ROOT, 'public/favicon.svg');
      if (fs.existsSync(favicon)) {
        const data = Buffer.from(fs.readFileSync(favicon)).toString('base64');
        html = html.replace(
          /<link rel="icon"[^>]*href="\/favicon\.svg"[^>]*>/,
          `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${data}" />`,
        );
      }

      fs.writeFileSync(htmlPath, html, 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [react(), singleFileHtml()],
  define: {
    'import.meta.env.VITE_STATIC_BUILD': JSON.stringify('1'),
  },
  resolve: {
    alias: [
      // 101 CJK subset WOFF2 files (~5 MB) would bloat the single HTML; use the
      // system CJK stack already declared in --font-body / --font-pixel instead.
      {
        find: '@fontsource-variable/noto-sans-sc/index.css',
        replacement: path.resolve(ROOT, 'src/styles/empty-font.css'),
      },
    ],
  },
  build: {
    outDir: OUT_DIR,
    emptyOutDir: false,
    sourcemap: false,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
