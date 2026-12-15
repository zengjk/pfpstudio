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
type AssetKey = 'original' | 'matte' | 'background';
interface StoredBytes { bytes: ArrayBuffer; type: string }
type StoredProject = Omit<SavedProject, AssetKey> & Partial<Record<AssetKey, Blob | StoredBytes>>;
const portableAssets = new WeakMap<Blob, Promise<StoredBytes>>();
let preferPortableAssets = false;

function storedBlob(value: unknown): Blob | undefined {
  if (value === undefined || value instanceof Blob) return value;
  if (value && typeof value === 'object' && 'bytes' in value && value.bytes instanceof ArrayBuffer &&
      'type' in value && typeof value.type === 'string') {
    return new Blob([value.bytes], { type: value.type });
  }
  throw new Error('Invalid or unsupported saved project.');
}

function storedBytes(blob: Blob | undefined): Promise<StoredBytes | undefined> {
  if (!blob) return Promise.resolve(undefined);
  const existing = portableAssets.get(blob);
  if (existing) return existing;
  const encoded = blob.arrayBuffer().then(bytes => ({ bytes, type: blob.type })).catch((error: unknown) => {
    portableAssets.delete(blob);
    throw error;
  });
  portableAssets.set(blob, encoded);
  return encoded;
}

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
        const value: StoredProject | undefined = request.result;
        try {
          if (value === undefined) {
            resolve(undefined);
            return;
          }
          if (!value || value.version !== 1 || !validDesign(value.design) || !validRefinement(value.refinement)) {
            throw new Error('Invalid or unsupported saved project.');
          }
          resolve({
            ...value, original: storedBlob(value.original), matte: storedBlob(value.matte),
            background: storedBlob(value.background),
          });
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

async function writeRecord(project: StoredProject, signal: AbortSignal) {
  signal.throwIfAborted();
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

export async function writeProject(project: SavedProject, signal: AbortSignal) {
  const hasAssets = !!(project.original || project.matte || project.background);
  if (!hasAssets) return writeRecord(project, signal);
  if (!preferPortableAssets) {
    try {
      await writeRecord(project, signal);
      return;
    } catch (error) {
      // Private WebKit can reject Blob/File values while still supporting ordinary IndexedDB records.
      if (!(error instanceof DOMException) || error.name !== 'UnknownError') throw error;
      signal.throwIfAborted();
    }
  }
  const [original, matte, background] = await Promise.all([
    storedBytes(project.original), storedBytes(project.matte), storedBytes(project.background),
  ]);
  await writeRecord({ ...project, original, matte, background }, signal);
  preferPortableAssets = true;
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


export async function restoreAssets(project: SavedProject, fallback: () => PortraitAssets): Promise<PortraitAssets> {
  const portrait = await restorePortrait(project);
  let backgroundPhoto: BackgroundPhoto | undefined;
  try {
    if (project.background) {
      backgroundPhoto = { original: project.background, image: await decodeImage(project.background) };
    }
    const assets = portrait ?? fallback();
    return backgroundPhoto ? { ...assets, backgroundPhoto } : assets;
  } catch (error) {
    if (portrait?.source instanceof ImageBitmap) portrait.source.close();
    throw error;
  }
}
