# PFP Studio

PFP Studio edits profile pictures in the browser. The source image stays in browser memory during editing.

## Local development

Use Node.js 22.18 or newer.

```sh
npm install
npm run models:download
npm run dev
```

For a static production build, run `npm run build` and serve `dist/`. Use `npm run preview` to check that build locally. The optional MODNet download must finish before building if the static site should include automatic cutout.

See [release checklist](docs/RELEASE.md) for verification and remaining work.

On a production build served over HTTPS or localhost, the service worker caches the editor after installation. The model and WASM assets are cached when the controlled app successfully downloads them for a cutout. Browser storage can be evicted. Use **Export → Save editable project** to keep a portable copy and **Photo → Open project** to restore it.
