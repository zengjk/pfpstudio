import { layer, type PortraitAssets } from '../render/canvas.ts';
import { fitMattingInput, matteRGBA, normalizeRGB } from './pixels.ts';
import type { Request, Response } from './worker.ts';

export interface MattingProvider {
  segment(image: PortraitAssets, signal: AbortSignal): Promise<HTMLCanvasElement>;
}

export class ModnetProvider implements MattingProvider {
  private worker?: Worker;
  private pending: Promise<unknown> = Promise.resolve();

  private run(request: Request) {
    return new Promise<Extract<Response, { kind: 'success' }>>((resolve, reject) => {
      const worker = this.worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      function cleanup() {
        worker.removeEventListener('message', reply);
        worker.removeEventListener('error', fail);
        worker.removeEventListener('messageerror', fail);
      }
      const fail = () => {
        cleanup();
        worker.terminate();
        if (this.worker === worker) this.worker = undefined;
        reject(new Error('Could not start the local matting worker.'));
      };
      function reply({ data }: MessageEvent<Response>) {
        cleanup();
        if (data.kind === 'success') resolve(data);
        else reject(new Error(data.message));
      }
      worker.addEventListener('message', reply);
      worker.addEventListener('error', fail);
      worker.addEventListener('messageerror', fail);
      try {
        worker.postMessage(request, [request.rgb.buffer]);
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
  }

  segment(image: PortraitAssets, signal: AbortSignal) {
    const job = this.pending.then(async () => {
      signal.throwIfAborted();
      const size = 512;
      const input = layer(size, size);
      const fit = fitMattingInput(image.width, image.height, size);
      input.fillStyle = '#808080';
      input.fillRect(0, 0, size, size);
      input.drawImage(image.source, fit.x, fit.y, fit.width, fit.height);
      const rgb = normalizeRGB(input.getImageData(0, 0, size, size).data);
      const modelUrl = new URL(`${import.meta.env.BASE_URL}models/modnet.onnx`, document.baseURI).href;
      const { width, height, alpha } = await this.run({ modelUrl, size, rgb });
      signal.throwIfAborted();
      const mask = layer(width, height);
      const pixels = mask.createImageData(width, height);
      pixels.data.set(matteRGBA(alpha));
      mask.putImageData(pixels, 0, 0);
      const cropped = layer(fit.width, fit.height);
      cropped.drawImage(mask.canvas, fit.x * width / size, fit.y * height / size,
        fit.width * width / size, fit.height * height / size, 0, 0, fit.width, fit.height);
      return cropped.canvas;
    });
    this.pending = job.catch(() => undefined);
    return job;
  }
}
