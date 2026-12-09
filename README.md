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

## Release verification

Install the browser binaries, model and public smoke-test portrait, then run the development and production checks. The release command writes separate Playwright reports under `playwright-report/development` and `playwright-report/production`.

```sh
npm install
npx playwright install chromium firefox webkit chrome msedge
npm run models:download
npm run fixtures:download
npm run verify:release
```

Set `PFP_PORTRAITS` to an authorized corpus to measure the model across more portraits. The default public fixture covers integration. The release checklist tracks the broader model evaluation and real-device coverage. Ordinary `npm run test:e2e` uses Playwright’s bundled browsers, while the release command also runs the installed Chrome and Edge channels.

With a trusted offline copy of the pinned model, run `npm run models:download -- fp32 /path/to/model.onnx` to install it without network access. Use `quantized` for the optional benchmark artifact. The installer checks the SHA-256 before replacing any existing model, and subsequent runs can reuse the verified local file.

Install the optional local detector for **Photo → Fit face** with `npm run models:download -- face`. The model comes from [OpenCV Zoo’s MIT-licensed YuNet distribution](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet).
