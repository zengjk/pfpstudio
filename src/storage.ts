import { decodeImage, decodePhoto } from './assets.ts';
import { imageDimensions } from './image-header.ts';
import { layer, type BackgroundPhoto, type PortraitAssets } from './render/canvas.ts';
import { validDesign, validRefinement } from './project-validation.ts';
import type { Design } from './render/document.ts';
import type { Refinement } from './render/refinement.ts';

export interface SavedProject {
  version: 1;
  design: Design;
  refinement: Refinement;
  original?: Blob;
  matte?: Blob;
  background?: Blob;
}

const storeName = 'projects';
const key = 'active';

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('pfp-studio', 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Project storage is blocked.'));
    };
  });
}

export async function readProject(): Promise<SavedProject | undefined> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(storeName).objectStore(storeName).get(key);
      request.onsuccess = () => {
        const value: SavedProject | undefined = request.result;
        if (value !== undefined && (!value || value.version !== 1 || !validDesign(value.design) ||
            !validRefinement(value.refinement) || (value.original !== undefined && !(value.original instanceof Blob)) ||
            (value.matte !== undefined && !(value.matte instanceof Blob)) ||
            (value.background !== undefined && !(value.background instanceof Blob)))) {
          reject(new Error('Invalid or unsupported saved project.'));
        } else {
          resolve(value);
        }
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function writeProject(project: SavedProject, signal: AbortSignal) {
  const db = await openDatabase();
  try {
    signal.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore(storeName).put(project, key);
    });
  } finally {
    db.close();
  }
}

const encodedMasks = new WeakMap<HTMLCanvasElement, Promise<Blob>>();

export function encodeBaseMatte(matte: CanvasImageSource) {
  if (!(matte instanceof HTMLCanvasElement)) throw new Error('Unexpected matte source.');
  const existing = encodedMasks.get(matte);
  if (existing) return existing;
  const encoding = new Promise<Blob>((resolve, reject) => {
    matte.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not save the matte.')), 'image/png');
  }).catch((error: unknown) => {
    encodedMasks.delete(matte);
    throw error;
  });
  encodedMasks.set(matte, encoding);
  return encoding;
}

async function restorePortrait(project: SavedProject): Promise<PortraitAssets | undefined> {
  if (!project.original) return undefined;
  const assets = await decodePhoto(project.original);
  if (!project.matte) return assets;
  try {
    const { width, height } = await imageDimensions(project.matte);
    if (!width || !height || width > 2048 || height > 2048) {
      throw new Error('The project matte exceeds the supported dimensions.');
    }
    const bitmap = await createImageBitmap(project.matte);
    try {
      const context = layer(bitmap.width, bitmap.height);
      context.drawImage(bitmap, 0, 0);
      return { ...assets, matte: context.canvas };
    } finally {
      bitmap.close();
    }
  } catch (error) {
    assets.source.close();
    throw error;
  }
}


export async function restoreAssets(project: SavedProject, fallback: PortraitAssets): Promise<PortraitAssets> {
  const portrait = await restorePortrait(project);
  let backgroundPhoto: BackgroundPhoto | undefined;
  try {
    if (project.background) {
      backgroundPhoto = { original: project.background, image: await decodeImage(project.background) };
    }
    return backgroundPhoto ? { ...(portrait ?? fallback), backgroundPhoto } : portrait ?? fallback;
  } catch (error) {
    if (portrait?.source instanceof ImageBitmap) portrait.source.close();
    throw error;
  }
}
