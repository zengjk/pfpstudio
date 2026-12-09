import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import wasmBinary from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import wasmModule from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url';

import { selectedModel } from './selected-model.ts';
import { modelMatchesHash } from './integrity.ts';

interface Matte {
  width: number;
  height: number;
  alpha: Float32Array;
}

let session: Promise<InferenceSession> | undefined;

function initialize(modelUrl: string) {
  session ??= (async () => {
    env.wasm.numThreads = 1;
    env.wasm.wasmPaths = { wasm: wasmBinary, mjs: wasmModule };
    const response = await fetch(modelUrl, { mode: 'same-origin' });
    if (!response.ok) throw new Error('MODNet model unavailable. Run npm run models:download.');
    const bytes = await response.arrayBuffer();
    const subtle = globalThis.crypto?.subtle;
    if (subtle && !await modelMatchesHash(bytes, selectedModel.sha256, subtle)) {
      throw new Error('MODNet integrity check failed. Reinstall the model and reload.');
    }
    return InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  })().catch((error: unknown) => {
    session = undefined;
    throw error;
  });
  return session;
}

export async function runMatting(modelUrl: string, size: number, rgb: Float32Array): Promise<Matte> {
  const model = await initialize(modelUrl);
  const input = new Tensor('float32', rgb, [1, 3, size, size]);
  try {
    const outputs = await model.run({ [model.inputNames[0]]: input });
    try {
      const output = outputs[model.outputNames[0]];
      const [batch, channels, height, width] = output.dims;
      if (batch !== 1 || channels !== 1 || !height || !width || !(output.data instanceof Float32Array) ||
          output.data.length !== width * height) throw new Error('Unexpected MODNet output shape.');
      return { width, height, alpha: new Float32Array(output.data) };
    } finally {
      for (const output of Object.values(outputs)) output.dispose();
    }
  } finally {
    input.dispose();
  }
}
