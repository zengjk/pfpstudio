import { runMatting } from './session.ts';

export interface Request {
  modelUrl: string;
  size: number;
  rgb: Float32Array;
}

export type Response =
  | { kind: 'success'; width: number; height: number; alpha: Float32Array }
  | { kind: 'error'; message: string };

const worker = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage: (response: Response, transfer?: Transferable[]) => void;
};

worker.onmessage = async ({ data }) => {
  try {
    const result = await runMatting(data.modelUrl, data.size, data.rgb);
    worker.postMessage({ kind: 'success', ...result }, [result.alpha.buffer]);
  } catch (error) {
    worker.postMessage({ kind: 'error', message: error instanceof Error ? error.message : 'Automatic cutout failed.' });
  }
};
