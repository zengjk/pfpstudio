import { layer, type PortraitAssets } from '../render/canvas.ts';
import { fitMattingInput, matteRGBA, normalizeRGB } from './pixels.ts';
import faceModel from './face-model.json';
import { planarBgr } from './face.ts';
import { selectedModel } from './selected-model.ts';
import type { Request, Response } from './worker.ts';
import type { MattingStage } from './session.ts';

const deadlineStage: Record<MattingStage, string> = {
  model: ' while downloading the model',
  engine: ' while starting the cutout engine',
  cutout: ' while processing the photo',
};

export interface MattingProvider {
  segment(image: PortraitAssets, signal: AbortSignal, progress?: (stage: MattingStage) => void): Promise<HTMLCanvasElement>;
}

export class ModnetProvider implements MattingProvider {
  private worker?: Worker;
  private pending: Promise<unknown> = Promise.resolve();

  private run(request: Request, signal: AbortSignal, progress?: (stage: MattingStage) => void) {
    return new Promise<Exclude<Response, { kind: 'error' } | { kind: 'progress' }>>((resolve, reject) => {
      signal.throwIfAborted();
      const worker = this.worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      let stage: MattingStage | undefined;
      const cleanup = () => {
        window.clearTimeout(deadline);
        signal.removeEventListener('abort', cancel);
        worker.removeEventListener('message', reply);
        worker.removeEventListener('error', fail);
        worker.removeEventListener('messageerror', fail);
      };
      const stop = (reason: unknown) => {
        cleanup();
        worker.terminate();
        if (this.worker === worker) this.worker = undefined;
        reject(reason);
      };
      const cancel = () => stop(signal.reason);
      const fail = () => stop(new Error('The local matting worker stopped. Retry or refine the mask by hand.'));
      const reply = ({ data }: MessageEvent<Response>) => {
        if (data.kind === 'progress') {
          stage = data.stage;
          if (!signal.aborted) progress?.(stage);
          return;
        }
        cleanup();
        if (data.kind !== 'error') resolve(data);
        else reject(new Error(data.message));
      };
      const deadline = window.setTimeout(() => {
        const detail = stage ? deadlineStage[stage] : '';
        stop(new Error(`Automatic cutout took too long${detail}. Retry or import a transparent cutout.`));
      }, 60_000);
      worker.addEventListener('message', reply);
      worker.addEventListener('error', fail);
      worker.addEventListener('messageerror', fail);
      signal.addEventListener('abort', cancel, { once: true });
      try {
        worker.postMessage(request, [request.rgb.buffer]);
      } catch (error) {
        stop(error);
      }
    });
  }

  segment(image: PortraitAssets, signal: AbortSignal, progress?: (stage: MattingStage) => void) {
    const job = this.pending.then(async () => {
      signal.throwIfAborted();
      const size = 512;
      const input = layer(size, size);
      const fit = fitMattingInput(image.width, image.height, size);
      input.fillStyle = '#808080';
      input.fillRect(0, 0, size, size);
      input.drawImage(image.source, fit.x, fit.y, fit.width, fit.height);
      const rgb = normalizeRGB(input.getImageData(0, 0, size, size).data);
      const modelUrl = new URL(`${import.meta.env.BASE_URL}models/${selectedModel.filename}`, document.baseURI).href;
      const result = await this.run({ modelUrl, size, rgb }, signal, progress);
      if (result.kind !== 'success') throw new Error('Unexpected matting response.');
      const { width, height, alpha } = result;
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

  detectFace(image: PortraitAssets, signal: AbortSignal) {
    const job = this.pending.then(async () => {
      signal.throwIfAborted();
      const size = 320;
      const input = layer(size, size);
      const fit = fitMattingInput(image.width, image.height, size);
      input.drawImage(image.source, fit.x, fit.y, fit.width, fit.height);
      const rgb = planarBgr(input.getImageData(0, 0, size, size).data);
      const modelUrl = new URL(`${import.meta.env.BASE_URL}models/${faceModel.filename}`, document.baseURI).href;
      const result = await this.run({ mode: 'face', modelUrl, size, rgb }, signal);
      if (result.kind !== 'face') throw new Error('Unexpected face response.');
      if (!result.bounds) return undefined;
      const normalize = (coordinate: number, offset: number, length: number) =>
        Math.max(0, Math.min(1, (coordinate * size - offset) / length));
      const { left, top, right, bottom } = result.bounds;
      const bounds = {
        left: normalize(left, fit.x, fit.width), top: normalize(top, fit.y, fit.height),
        right: normalize(right, fit.x, fit.width), bottom: normalize(bottom, fit.y, fit.height),
      };
      return bounds.right > bounds.left && bounds.bottom > bounds.top ? bounds : undefined;
    });
    this.pending = job.catch(() => undefined);
    return job;
  }
}
