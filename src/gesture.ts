import type { Design } from './render/document.ts';
import type { Point } from './render/refinement.ts';

export type Pose = Pick<Design['subject'], 'x' | 'y' | 'scale' | 'rotation'>;

function position(value: number) {
  return Math.max(-1, Math.min(2, value));
}

export function transformPose(pose: Pose, first: readonly Point[], current: readonly Point[], width: number, height: number): Pose {
  const origin = first[0];
  const target = current[0];
  if (first.length === 1 || current.length === 1) {
    return {
      ...pose,
      x: position(pose.x + (target.x - origin.x) / width),
      y: position(pose.y + (target.y - origin.y) / height),
    };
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
    x: position((currentCenter.x + dx * cos - dy * sin) / width),
    y: position((currentCenter.y + dx * sin + dy * cos) / height),
    scale,
    rotation: ((rotation + 180) % 360 + 360) % 360 - 180,
  };
}

export function snapPosition(pose: Pose, shape: Design['background'], width: number, height: number, distance = 8) {
  const unit = Math.min(width, height);
  const xTargets = [.5];
  const yTargets = [.5];
  if (shape.shape !== 'canvas') {
    const angle = shape.rotation * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const w = shape.width * unit / 2;
    const h = shape.height * unit / 2;
    const rx = shape.shape === 'circle' ? w : shape.shape === 'ellipse'
      ? Math.hypot(w * cos, h * sin) : Math.abs(w * cos) + Math.abs(h * sin);
    const ry = shape.shape === 'circle' ? w : shape.shape === 'ellipse'
      ? Math.hypot(w * sin, h * cos) : Math.abs(w * sin) + Math.abs(h * cos);
    xTargets.push(shape.x, shape.x - rx / width, shape.x + rx / width);
    yTargets.push(shape.y, shape.y - ry / height, shape.y + ry / height);
  }

  function closest(value: number, targets: number[], pixels: number) {
    let match: number | undefined;
    let limit = distance;
    for (const target of targets) {
      if (target < 0 || target > 1) continue;
      const gap = Math.abs(target - value) * pixels;
      if (gap < limit) {
        limit = gap;
        match = target;
      }
    }
    return match;
  }

  const x = closest(pose.x, xTargets, width);
  const y = closest(pose.y, yTargets, height);
  return { pose: { ...pose, x: x ?? pose.x, y: y ?? pose.y }, guides: { x, y } };
}
