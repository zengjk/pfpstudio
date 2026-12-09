import type { InferenceSession, Tensor } from 'onnxruntime-web/wasm';

export async function inferMatte(model: InferenceSession, input: Tensor) {
  try {
    const outputs = await model.run({ [model.inputNames[0]]: input });
    try {
      const output = outputs[model.outputNames[0]];
      if (!output || output.dims.length !== 4) throw new Error('Unexpected MODNet output shape.');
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
