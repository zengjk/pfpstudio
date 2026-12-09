import manifest from './model.json';

export const selectedModel = import.meta.env.VITE_PFP_MODEL === 'quantized' ? manifest.quantized : manifest;
