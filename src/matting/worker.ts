import type { Bounds } from '../render/framing.ts';
import { runFaceDetection, runMatting, type MattingStage } from './session.ts';

export interface Request {
  mode?: 'face';
  modelUrl: string;
  size: number;
  rgb: Float32Array;
}

export type Response =
  | { kind: 'success'; width: number; height: number; alpha: Float32Array }
  | { kind: 'face'; bounds?: Bounds }
  | { kind: 'progress'; stage: MattingStage }
  | { kind: 'error'; message: string };

const worker = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage: (response: Response, transfer?: Transferable[]) => void;
};

worker.onmessage = async ({ data }) => {
  try {
    if (data.mode === 'face') {
      const bounds = await runFaceDetection(data.modelUrl, data.size, data.rgb);
      worker.postMessage({ kind: 'face', bounds });
      return;
    }
    const result = await runMatting(data.modelUrl, data.size, data.rgb, stage => worker.postMessage({ kind: 'progress', stage }));
    worker.postMessage({ kind: 'success', ...result }, [result.alpha.buffer]);
  } catch (error) {
    worker.postMessage({ kind: 'error', message: error instanceof Error ? error.message : 'Automatic cutout failed.' });
  }
};
