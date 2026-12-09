import type { Design } from './render/document.ts';
import type { Point } from './render/refinement.ts';

export type Pose = Pick<Design['subject'], 'x' | 'y' | 'scale' | 'rotation'>;

export function transformPose(pose: Pose, first: readonly Point[], current: readonly Point[], width: number, height: number): Pose {
  const origin = first[0];
  const target = current[0];
  if (first.length === 1 || current.length === 1) {
    return { ...pose, x: pose.x + (target.x - origin.x) / width, y: pose.y + (target.y - origin.y) / height };
  }
  const startCenter = { x: (origin.x + first[1].x) / 2, y: (origin.y + first[1].y) / 2 };
  const currentCenter = { x: (target.x + current[1].x) / 2, y: (target.y + current[1].y) / 2 };
  const start = { x: first[1].x - origin.x, y: first[1].y - origin.y };
  const end = { x: current[1].x - target.x, y: current[1].y - target.y };
  const factor = Math.hypot(end.x, end.y) / Math.max(1, Math.hypot(start.x, start.y));
  const scale = Math.max(.1, Math.min(4, pose.scale * factor));
  const angle = Math.atan2(start.x * end.y - start.y * end.x, start.x * end.x + start.y * end.y);
  const dx = (pose.x * width - startCenter.x) * scale / pose.scale;
  const dy = (pose.y * height - startCenter.y) * scale / pose.scale;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotation = pose.rotation + angle * 180 / Math.PI;
  return {
    x: (currentCenter.x + dx * cos - dy * sin) / width,
    y: (currentCenter.y + dx * sin + dy * cos) / height,
    scale,
    rotation: ((rotation + 180) % 360 + 360) % 360 - 180,
  };
}
