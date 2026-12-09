import { validDesign } from './project-validation.ts';
import type { Design } from './render/document.ts';

export interface TemplateLibrary {
  favorites: string[];
  custom: { id: string; design: Design }[];
}

const libraryKey = 'pfp-studio:templates';

export function readLibrary(): TemplateLibrary {
  try {
    const value = JSON.parse(localStorage.getItem(libraryKey) ?? 'null');
    if (value && Array.isArray(value.favorites) && Array.isArray(value.custom)) {
      return {
        favorites: value.favorites.filter((id: unknown) => typeof id === 'string'),
        custom: value.custom.filter((entry: { id: unknown; design: unknown } | null) =>
          entry && typeof entry.id === 'string' && validDesign(entry.design)),
      };
    }
  } catch {
    // An unavailable or damaged library should not block editing.
  }
  return { favorites: [], custom: [] };
}

export function storeLibrary(library: TemplateLibrary) {
  localStorage.setItem(libraryKey, JSON.stringify(library));
}

export function invertPalette(design: Design): Design {
  const { fill } = design.background;
  if (fill.type !== 'linear' && fill.type !== 'radial') return design;
  const stops = [...fill.stops].reverse().map(stop => ({ ...stop, position: 1 - stop.position }));
  return { ...design, background: { ...design.background, fill: { ...fill, stops } } };
}
