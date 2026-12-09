# V1 release checklist

- [x] Verify Sunset Pop in Chromium against the illustrated reference and sampled clip pixels.
- [ ] Verify real local MODNet inference, compare with a lightweight alternative, and benchmark a representative portrait set.
- [ ] Verify brush refinement and the twelve user-photo templates in-browser. Verify drag, pinch and rotation, snapping guides, fill and color controls, custom paths, side and angled clipping, and the interaction of shadow, glow and additional silhouette effects with the clipping boundary.
- [x] Verify Chromium autosave, brush undo and redo, offline reload, cached inference, and portable project round trips.
- [ ] Verify import, editing, reload, export and network privacy across desktop browsers and the mobile viewport.
- [x] Install dependencies, typecheck, build, and exercise both the development and static production entry points in Chromium.
- [ ] Capture demo screenshots and record device coverage and measured performance.

## Model candidate

The app targets the 25.9 MB FP32 ONNX export of MODNet by Xenova, derived from the photographic portrait model. Both upstream MODNet and the export list Apache 2.0. The download script validates the model against the file listing's SHA-256, `07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9`. The browser uses same-origin model and runtime assets and a single-threaded ONNX Runtime Web WASM session in a dedicated worker. The provider preserves the input aspect ratio within a padded 512 × 512 tensor, then crops away the padding and projects the soft output onto the original; portrait quality across aspect ratios still needs measurement. [Upstream project](https://github.com/ZHKKKe/MODNet) · [ONNX export](https://huggingface.co/Xenova/modnet/blob/main/onnx/model.onnx)

## Current verification

The dependency-free numerical tests cover dimensions, pop-out coverage, duotone alpha, RGB tensor preprocessing and conversion of fractional matte output. With dependencies now provisioned, the configured TypeScript check, production build, all 23 unit test files, and both integration test files passed. The build included the verified MODNet and optional YuNet artifacts. Desktop Chromium passed on the VPS. The other desktop engines, mobile profiles and real-device checks remain open.

The pinned ONNX Runtime Web 1.22.0 package ran both hash-verified models outside the browser with one WASM thread. On the public-domain astronaut fixture, FP32 MODNet initialized in 520 ms and ran three inferences in 2.19–2.29 s each, producing 134,232 foreground, 118,524 background and 9,388 soft pixels at the documented thresholds. YuNet initialized in 328 ms, detected the same face as the earlier runtime in 58 ms and returned its normalized bounds. Both tests used the application's preprocessing and output handling. They do not cover worker loading or device performance.

Browser suites ran on the VPS because the local sandbox denied Vite’s loopback bind and Chromium’s socket operations.

The Playwright workflow is configured for Chromium, Firefox, WebKit, an emulated iPhone 13 and an emulated Pixel 7. The Pixel profile checks two-touch transform and grouped undo via Chromium’s DevTools Protocol. Run `npm run test:e2e` against the development server, or `PFP_E2E_BUILD=1 npm run test:e2e` against a production build. Real-device iOS and Android coverage is still pending, including the mobile front-camera file picker. Browser camera availability and returned file format depend on the device.

### Desktop Chromium performance on the VPS

The Playwright report at `495f953` recorded the following single-run timings.

| Measurement | Development | Production |
| --- | ---: | ---: |
| Slider input to two animation frames | 52.6 ms | 59.0 ms |
| Automated drag, 12 input steps | 869 ms | 626 ms |
| 2048 px PNG download | 1.03 s | 0.89 s |
| Astronaut import to matte ready | 3.92 s | 5.91 s |
| Cached-model rerun after an offline reload | — | 3.95 s |

The slider and export measurements were below the 100 ms and 3 s desktop targets on this run. The import and offline rerun timings include model session setup and browser work, so they do not isolate the under-5-second post-initialization target. The drag timing includes Playwright input overhead and cannot establish frame rate. Mobile latency, memory, and matte quality across a representative portrait set still need measurement.


## P1 coverage

Desktop Chromium verified portable ZIP project restore, template batch export, and offline shell reload. Optional automatic face positioning uses the YuNet detector described below.

## Renderer measurements

A Node.js 22.22.0 run on this workspace measured the isolated distance field plus outline alpha pass on a synthetic disk. It took 50 ms at 512 × 512 and 312 ms at 2048 × 2048. These single-run measurements exclude browser readback, clipping, canvas compositing and encoding. The browser caches transformed portrait pixels and distance fields across changes to the background, outline paint and foreground color. It also reuses clipping masks and up to two outline alpha rasters per canvas while their dependencies stay the same. Full editor and export latency still need measurement.
 The browser performance test records slider-to-frame, automated drag and 2048-pixel download timings. The drag measurement includes Playwright input overhead and does not establish a renderer frame rate.

For the real-model benchmark, place authorized opaque JPEG, PNG or WebP portraits outside the repository and run `PFP_PORTRAITS=/absolute/path npm run test:e2e -- matting.spec.ts` after downloading the model and browsers. The test attaches per-fixture import-to-matte timings and pixel coverage. Compare the cold first run separately from warm runs. Visual review of hair, occlusions, lighting, and model alternatives remains required.
The production form of the benchmark also reloads offline and reprocesses the restored project using the cached model and WASM assets.

JPEG exports composite transparent canvas areas over white. PNG and JPEG are encoded from a fresh render and have ancillary PNG chunks and JPEG metadata segments removed. Clipboard export sends PNG through the browser's Clipboard API. Custom longest-edge sizes are limited to 64–2048 px.

The original illustrated [Sunset Pop reference](../tests/fixtures/sunset-pop-reference.svg) is an independent vector composition, with the portrait and white stroke drawn before the combined circle-and-half-plane clip. The browser test compares the rendered 512 px canvas against a fixed [PNG rasterized from that SVG](../tests/fixtures/sunset-pop-reference.png) using librsvg and Cairo, with tolerance for edge antialiasing. This fixture represents expected composition and is separate from the demo screenshot captured by Playwright.

### Reproducible public-domain smoke test

Use the scikit-image v0.25.2 NASA portrait of Eileen Collins to exercise the real-model workflow without private photos. The download script verifies the SHA-256 in the scikit-image data registry and keeps the image under the ignored test-fixture directory. This single image checks integration and does not establish matting quality across a diverse corpus. [Image provenance](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut) · [SHA-256 registry](https://github.com/scikit-image/scikit-image/blob/v0.25.2/skimage/data/_registry.py)

```sh
npm run models:download
npm run fixtures:download
PFP_PORTRAITS=tests/fixtures/downloaded npm run test:e2e -- matting.spec.ts
PFP_E2E_BUILD=1 PFP_PORTRAITS=tests/fixtures/downloaded npm run test:e2e -- matting.spec.ts
```

The production document includes a Content Security Policy restricting connections to the app origin. The matting worker is created from the app bundle and fetches its model with same-origin mode. The browser workflow monitors requests while editing, and a separate production test checks that the document policy blocks an off-origin probe before it reaches the network.

### Lightweight MODNet comparison

The 6.63 MB quantized Xenova export can be compared against the default 25.9 MB FP32 export using the same fixtures and browser profiles. Both downloads use the pinned repository revision and validate their published SHA-256. The quantized candidate is an alternative artifact of the same portrait architecture. Quality and WASM compatibility still need measurement, and a comparison with a different lightweight architecture remains open. [FP32 model](https://huggingface.co/Xenova/modnet/blob/7e0f55f28727b43369531f75e0539ecc4912af82/onnx/model.onnx) · [Quantized model](https://huggingface.co/Xenova/modnet/blob/7e0f55f28727b43369531f75e0539ecc4912af82/onnx/model_quantized.onnx)

```sh
npm run models:download -- quantized
VITE_PFP_MODEL=quantized PFP_PORTRAITS=/absolute/path npm run verify:release
```

The quantized reports use distinct output directories and include the artifact filename. Run the baseline with the same corpus and the default model selection.

## Offline TypeScript checks

A TypeScript 5.8.3 compiler retrieved from the Deno v2.3.0 source tree transpiled all 38 application, configuration, and browser-test TypeScript files, including TSX, with zero syntax diagnostics. A separate strict semantic check of 21 source modules using the matching ES2022 and DOM declarations returned zero diagnostics. The semantic check excluded the React UI and modules requiring unavailable package declarations, including the ONNX provider and ZIP integration. The configured npm typecheck was subsequently run successfully. [Compiler provenance](https://github.com/denoland/deno/blob/v2.3.0/cli/tsc/00_typescript.js)

A subsequent offline check covered all 32 application modules, including the React UI, ONNX worker and ZIP integration. It used the recovered TypeScript 5.8.3 compiler with upstream React/React DOM and CSS declarations, Vite 6.3.6 client declarations, ONNX Runtime 1.22.0 sources and fflate 0.8.2 sources. No diagnostics pointed to application files. The reconstructed dependency tree itself emitted 182 diagnostics, and the React declarations came from DefinitelyTyped rather than the installed package versions. This is additional source-level evidence. The normal npm typecheck and production build were subsequently run successfully.

The optional background photo is stored separately from the portrait and mask in IndexedDB and portable projects. Photo-fill blur uses the Canvas 2D filter when available and a low-resolution resampling fallback in other browsers.

Connected-subject selection keeps one separate region of the automatic matte and preserves its immediate soft edge. Subjects joined in the matte require brush refinement; the app does not attempt to identify individual people in overlapping regions.

HEIC import uses native decoding when available, with an image-element fallback. It does not bundle an HEVC decoder. Header bounds are tested, but real Safari and iPhone decoding remain unverified. [WebKit HEIC support](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/)

**Fit visible portrait** estimates a centered crop from the editable matte without additional inference. **Fit face** runs a separate local detector on demand and applies an undoable position and scale.

Set `PFP_GROUND_TRUTH` to a directory of opaque grayscale reference mattes with matching portrait basenames and aspect ratios. The benchmark then reports alpha MAE, foreground IoU, and MAE on soft reference edges in the rendered image area. Set `PFP_BENCHMARK_PREVIEWS=1` to retain alpha preview images in the local Playwright report for visual review.

## Browser and device coverage

On the VPS at `495f953`, Playwright Chromium passed the real MODNet first-import test against a fresh Vite cache with the public astronaut fixture. The test took 4.7 s, including browser navigation and assertions. The full development suite passed 18 tests with four expected skips in 28.0 s. The production suite passed 20 tests with two expected skips in 39.8 s, including offline inference, YuNet framing, export and the network policy. All three runs exited successfully. The skipped phone-only tests and browser compatibility checks still need their designated profiles.

The [desktop editor screenshot](sunset-pop-editor-chromium.png) was captured by Playwright from the production build at `7bc49ec` in a 1280 × 720 Chromium viewport. It shows the original illustrated Sunset Pop demo before importing a photo.

The release command enables the installed Google Chrome and Microsoft Edge channels in addition to Playwright Chromium, Firefox, WebKit and the two emulated phone profiles. Use (`PFP_E2E_BRANDED=1`) when invoking the browser suite directly to include the branded channels.

The real-device coverage still needed is Safari on macOS, Safari on iPhone and Chrome on Android. For each device, record the model, OS, browser version and commit. Check a cold model load, a warm cutout, brush refinement, pinch and rotation, reload and 2048 px PNG and JPEG export. On devices that expose them, also check the camera picker, HEIC decode, installation and offline reload over HTTPS. Capture the editor screenshots and note any unsupported features. The emulated iPhone and Pixel profiles provide viewport and input coverage independently of this real-device check.

## Offline renderer validation

The [Sunset Pop renderer output](sunset-pop-render.png) was generated by the application renderer and demo assets under Node using a temporary Canvas 2D adapter backed by the Skia CanvasKit CPU rasterizer. Its 512 px pixel comparison against the independent Cairo reference measured a mean absolute RGB channel error of 1.74 and an outlier fraction of 2.18% at a 24-channel-value threshold. The same renderer also produced a 2048 × 1152 transparent raster with zero corner alpha and fully opaque subject alpha. These checks exercise the render pipeline independently of React and the browser. The desktop Chromium screenshot and reference comparison are documented above.

A follow-up run of the same CanvasKit adapter reduced the 2048 × 1152 transparent render from 3.58 s to 2.66 s by coloring silhouette alpha directly and removing intermediate full-frame compositing passes. The 512 px visual comparison and sampled alpha results were identical. These timings are single-run adapter measurements and exclude output encoding; browser export timing still needs measurement.

The offline adapter additionally ran the shared export function through encoding and metadata removal. A 2048 × 1152 PNG decoded with transparent corners and opaque subject pixels. A 1024 × 576 JPEG decoded with opaque white corners. Reapplying metadata removal preserved both files' byte counts. End-to-end timings were 3.14 s for the PNG using CanvasKit and 0.79 s for the JPEG using the jpeg-js 0.4.4 encoder, so the adapter's PNG run exceeded the 3 s desktop export target. Browser `toBlob` timings remain unverified. [JPEG encoder source](https://github.com/jpeg-js/jpeg-js/blob/v0.4.4/lib/encoder.js)

The [twelve-template gallery](template-gallery-render.png) was rendered using the same offline CanvasKit adapter. The gallery exposed stray photo-edge outlines on rotated or fractionally placed layers. Applying the transformed matte over the full canvas removed those edges in the rerender. The 512 px Sunset Pop render retained its reference scores and output checksum. The gallery demonstrates the renderer's preset variety independently of the browser UI.

## Offline face-framing feasibility

An independently recovered ONNX Runtime Web 1.26.0 WASM bundle ran the OpenCV YuNet face detector on the downloaded public-domain astronaut fixture in Node, with one WASM thread. Initialization took 463 ms and a 320 × 320 inference took 76 ms. The highest-scoring face had a score of 0.937 and a 55.8 × 69.1 px box centered over the upper portion of the input. The tested model SHA-256 was `ebafce4e3c118d6554634be5c27ab333b4c047a9a8c3faf1d7cf93101c22f0f0`. Install the optional MIT-licensed model with `npm run models:download -- face`. The browser loads it only when the user selects **Fit face**. Desktop Chromium verified the browser worker through the Fit face workflow and its undo and redo assertions. [YuNet model source](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) · [Recovered runtime distribution](https://github.com/pascal-gujer/facetrace-standalone)

## Verified FP32 MODNet weights and offline inference

The GitHub mirror's `modnet.onnx` matches the pinned Xenova SHA-256 byte for byte. I installed the verified 25,888,640-byte file under the ignored local model directory. The public astronaut fixture and the app's RGB preprocessing and soft-alpha conversion ran with one WASM thread in the recovered ONNX Runtime Web 1.26.0 bundle under Node.

Two runs gave 0.54–0.85 s session initialization and 2.18–2.50 s per 512 × 512 inference. The matte contained 134,232 foreground pixels, 118,524 background pixels, and 9,388 soft pixels using the 0.03 and 0.97 thresholds. The [resulting alpha preview](modnet-smoke-alpha.png) shows the head, suit, and helmet, with a dark gap where the model treated part of the lower left suit as background. This smoke test covers the real weights and WASM arithmetic on one fixture. The app's pinned 1.22.0 worker, browser integration, quantized comparison, and diverse corpus still need verification. [Byte-identical model mirror](https://github.com/HarxSan/Modnet/blob/main/modnet.onnx) · [Fixture provenance](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut)

The worker and the offline smoke run now share the same inference and tensor cleanup function. Running that function against the pinned FP32 weights with the recovered 1.26.0 backend produced the same pixel counts in 2.11–2.29 s per inference. Tests also cover copying output before disposal and disposing tensors when result validation fails.

A ten-cutout repeat of the same public image through one 1.26.0 WASM session took 2.15–2.29 s per inference. All ten alpha planes had the same SHA-256. Process RSS was 399–400 MiB after each inference, with a 400 MiB peak. This includes Node, the recovered WASM runtime and the CanvasKit fixture decoder. It checks repeated inference on one image and does not establish browser memory use, mobile compatibility or quality across a portrait corpus. The service-worker generator also accepted the verified model in a sample output directory and included it in the on-demand cache allowlist.

### Aspect-ratio smoke test

The same offline runtime exercised the app's aspect-preserving gray padding on three crops of the public portrait. Counts exclude the added padding. Each crop retained foreground, background and fractional alpha.

| Input | Fitted area | Inference | Soft pixels |
| --- | --- | --- | --- |
| Square | 512 × 512 | 2.30 s | 9,388 |
| Portrait crop | 384 × 512 | 2.25 s | 5,989 |
| Landscape crop | 512 × 384 | 2.15 s | 4,585 |

The three inputs share one subject. A representative corpus with authorized photographs and reference mattes is still needed to assess hair, clothing, occlusion and lighting. PPM-100 documents commercial-use permissions for its source photographs and a CC BY-NC-SA 4.0 license for its annotated mattes, so its masks have a different usage scope from the source photos. [PPM-100 license terms](https://github.com/ZHKKKe/PPM#license)

The offline CanvasKit harness also ran the real refinement, render and history modules together. At the center of a hard stroke, the rendered alpha sequence was 255 → 0 → 255 → 0 → 255 for the original, erase, restore, undo and redo states. The feathered edge measured alpha 103 out of 255. The entire original 1024 × 1024 source raster compared byte for byte before and after those edits. The desktop Chromium Playwright workflow also verified brush input, undo and redo.

### Lightweight architecture comparison

U²-NetP is a 4,574,861-byte general foreground model from the Apache-2.0 U²-Net project. The recovered ONNX file matched rembg's published MD5 `8e83ca70e441ab06c318d82300c84806` and had SHA-256 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`. It was tested outside the app with the same Node/WASM runtime and public portrait as MODNet, using a 320 px input, rembg's channel normalization and output normalization, and bilinear resampling.

The U²-NetP runs took 2.58–2.97 s after a 0.49 s session initialization. Compared with MODNet's prediction, the foreground IoU was 0.968 and alpha MAE was 0.023. These are agreement metrics between models. The [U²-NetP alpha preview](u2netp-smoke-alpha.png) includes part of the flag on the left and produces a softer helmet edge. MODNet remains the default based on its cleaner result and faster inference on this fixture. Quality across a diverse corpus, browser performance and phone memory remain open. [U²-Net license](https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE) · [rembg artifact and checksum](https://github.com/danielgatis/rembg/blob/main/rembg/sessions/u2netp.py) · [Byte-identical ONNX mirror](https://github.com/Roy-rakun/u2net-models/blob/main/u2netp.onnx)
