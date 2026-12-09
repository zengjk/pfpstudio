import { layer, type PortraitAssets } from './canvas.ts';

/** Original drawing in grayscale, with an independent antialiased silhouette. */
export function demoPortrait(): PortraitAssets {
  const width = 1024;
  const height = 1024;
  const source = layer(width, height);
  const matte = layer(width, height);
  source.scale(width, height);
  matte.scale(width, height);
  const silhouette = new Path2D(
    'M.07 1Q.075 .75 .34 .64L.40 .59V.54Q.31 .47 .31 .31Q.30 .074 .50 .075' +
    'Q.70 .07 .69 .31Q.70 .47 .60 .54V.59L.66 .64Q.925 .75 .93 1Z',
  );
  matte.fill(silhouette);
  source.fillStyle = '#a2a2a2';
  source.fillRect(0, 0, 1, 1);

  const paint = (color: string, path: string) => {
    source.fillStyle = color;
    source.fill(new Path2D(path));
  };
  paint('#dedede', 'M.40 .60V.50H.60V.60L.50 .72Z');
  paint('#e9e9e9', 'M.34 .29Q.34 .12 .50 .12Q.66 .12 .66 .29V.39Q.64 .56 .50 .57Q.36 .55 .34 .39Z');
  paint('#383838', 'M.31 .42Q.28 .08 .49 .07Q.72 .06 .69 .40L.62 .25L.57 .33L.46 .21L.37 .40Z');
  paint('#ececec', 'M.39 .59L.50 .68L.61 .59L.65 .64L.55 .76L.50 .71L.45 .76L.35 .64Z');
  source.strokeStyle = '#636363';
  source.lineWidth = .009;
  source.lineCap = 'round';
  source.stroke(new Path2D('M.398 .38h.038M.563 .38h.038M.466 .48q.034 .021 .068 0'));
  return { source: source.canvas, matte: matte.canvas, width, height };
}
