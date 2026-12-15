const paths = {
  Photo: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 3 3 5-6 5 6M9 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  Cutout: 'M3 3h4M11 3h2M17 3h4v4M21 11v2M21 17v4h-4M7 21H3v-4M3 13v-2M3 7V3M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM6 18c1-5 11-5 12 0',
  Shape: 'M14 9V3H3v11h6M21 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0Z',
  Color: 'M12 21a9 9 0 1 1 9-9c0 6-8 1-8 5 0 1 2 4-1 4ZM7 12h.5M9 8h.5M13 7h.5M17 10h.5',
  Effects: 'M11 3c0 6-3 9-9 9 6 0 9 3 9 9 0-6 3-9 9-9-6 0-9-3-9-9ZM19 2v5M16.5 4.5h5M19 17v4M17 19h4',
  Templates: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Export: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  undo: 'M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7',
  redo: 'M15 5l6 6-6 6m6-6H10a7 7 0 0 0-7 7',
  upload: 'M12 16V3M6 9l6-6 6 6M4 16v4h16v-4',
  folder: 'M3 5h7l2 3h9v12H3zM3 11h18',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  check: 'M4 12l5 5L20 6',
  circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z',
  center: 'M12 2v20M2 12h20M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 8h8v8H8z',
  face: 'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5M9 9v1m6-1v1m-6 4q3 3 6 0',
  flipX: 'M12 3v18M8 6v12H2zM16 6v12h6z',
  flipY: 'M3 12h18M6 8h12V2zM6 16h12v6z',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  compare: 'M12 2v20M8 5H3v14h5m8 0h5V5h-5',
  copy: 'M8 8h12v13H8zM4 16V3h12',
  more: 'm6 15 6-6 6 6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
};

export function Icon({ name, size = 19 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
