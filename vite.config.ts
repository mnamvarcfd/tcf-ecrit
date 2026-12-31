import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** The page needs nothing from outside: the production build only loads its own files.
 * Left out in development, where Vite needs inline scripts. */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

export default defineConfig({
  // Relative paths: the build works from any folder, including a GitHub Pages project site.
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  server: { host: '127.0.0.1', port: 4748, strictPort: true },
  preview: { host: '127.0.0.1', port: 4748, strictPort: true },
});
