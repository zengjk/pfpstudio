import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasmBinary from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import wasmModule from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';

import { selectedModel } from './selected-model.ts';
import { modelMatchesHash } from './integrity.ts';
import faceModel from './face-model.json';
import { primaryFace } from './face.ts';
import { inferMatte } from './inference.ts';

const sessions = new Map<string, Promise<InferenceSession>>();
export type MattingStage = 'model' | 'engine' | 'cutout';

function initialize(modelUrl: string, sha256: string, label: string, progress?: (stage: MattingStage) => void) {
  const existing = sessions.get(modelUrl);
  if (existing) return existing;
  const loading = (async () => {
    env.wasm.numThreads = 1;
    env.wasm.wasmPaths = { wasm: wasmBinary, mjs: wasmModule };
    progress?.('model');
    const response = await fetch(modelUrl, { mode: 'same-origin' });
    if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
      throw new Error(`${label} model couldn't load. Check your connection and retry.`);
    }
    const bytes = await response.arrayBuffer();
    const subtle = globalThis.crypto?.subtle;
    if (subtle && !await modelMatchesHash(bytes, sha256, subtle)) {
      throw new Error(`${label} integrity check failed. Reinstall the model and reload.`);
    }
    progress?.('engine');
    return InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  })().catch((error: unknown) => {
    sessions.delete(modelUrl);
    throw error;
  });
  sessions.set(modelUrl, loading);
  return loading;
}

export async function runMatting(modelUrl: string, size: number, rgb: Float32Array, progress: (stage: MattingStage) => void) {
  const model = await initialize(modelUrl, selectedModel.sha256, 'MODNet', progress);
  progress('cutout');
  return inferMatte(model, new Tensor('float32', rgb, [1, 3, size, size]));
}

export async function runFaceDetection(modelUrl: string, size: number, rgb: Float32Array) {
  const model = await initialize(modelUrl, faceModel.sha256, 'YuNet');
  const input = new Tensor('float32', rgb, [1, 3, size, size]);
  try {
    const outputs = await model.run({ [model.inputNames[0]]: input });
    try {
      return primaryFace(name => {
        const data = outputs[name]?.data;
        if (!(data instanceof Float32Array)) throw new Error('Unexpected YuNet output.');
        return data;
      }, size);
    } finally {
      for (const output of Object.values(outputs)) output.dispose();
    }
  } finally {
    input.dispose();
  }
}
