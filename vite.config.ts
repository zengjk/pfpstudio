import { defineConfig } from 'vite';

const contentPolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  // The lazy matting worker must not trigger a dependency-optimization reload during import.
  optimizeDeps: { include: ['onnxruntime-web/wasm'] },
  plugins: [{
    name: 'pfp-production-content-policy',
    apply: 'build',
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: contentPolicy },
        injectTo: 'head-prepend',
      }];
    },
  }],
});
