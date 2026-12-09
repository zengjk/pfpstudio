import { unzipSync, zipSync } from 'fflate';
import { validDesign, validRefinement } from './project-validation.ts';
import type { SavedProject } from './storage.ts';

const manifest = 'project.json';
const original = 'assets/original';
const matte = 'assets/subject-mask.png';
const maxSize = 64 * 1024 * 1024;

export async function packProject(project: SavedProject) {
  const files: Record<string, Uint8Array> = {
    [manifest]: new TextEncoder().encode(JSON.stringify({
      version: project.version,
      design: project.design,
      refinement: project.refinement,
      originalType: project.original?.type,
    })),
  };
  if (project.original) files[original] = new Uint8Array(await project.original.arrayBuffer());
  if (project.matte) files[matte] = new Uint8Array(await project.matte.arrayBuffer());
  const bytes = zipSync(files, { level: 0 });
  return new Blob([bytes], { type: 'application/zip' });
}

export async function unpackProject(file: Blob): Promise<SavedProject> {
  if (file.size > maxSize) throw new Error('This project exceeds the 64 MB limit.');
  let expanded = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      if (![manifest, original, matte].includes(entry.name)) return false;
      expanded += entry.originalSize;
      if (expanded > maxSize || (entry.name === manifest && entry.originalSize > 4 * 1024 * 1024)) {
        throw new Error('This project exceeds the unpacked size limit.');
      }
      return true;
    },
  });
  if (!files[manifest]) throw new Error('This file is missing project.json.');
  const data = JSON.parse(new TextDecoder().decode(files[manifest]));
  if (data?.version !== 1 || !validDesign(data.design) || !validRefinement(data.refinement)) {
    throw new Error('Unsupported PFP Studio project.');
  }
  return {
    version: 1,
    design: data.design,
    refinement: data.refinement,
    original: files[original] ? new Blob([files[original]], { type: typeof data.originalType === 'string' ? data.originalType : '' }) : undefined,
    matte: files[matte] ? new Blob([files[matte]], { type: 'image/png' }) : undefined,
  };
}
