/**
 * 병변 윤곽 따기. AI가 알려준 병변 중심·크기 주변에서 붉은 기가 도는 영역을 찾아 테두리 좌표를 만든다.
 * 브라우저에서 사진 픽셀(ImageData)로 돌리고, 영역을 못 찾으면 AI가 준 크기로 둥근 윤곽을 쓴다.
 */

export interface Pixels { data: Uint8ClampedArray | number[]; width: number; height: number }
export interface Outline { points: [number, number][]; cx: number; cy: number; found: boolean }

const RAYS = 36;

/** 피부에서 염증이 있는 곳은 초록에 비해 빨강이 강하다. 3x3 평균으로 잡티를 누른다. */
function rednessMap(img: Pixels, x0: number, y0: number, w: number, h: number): Float32Array {
  const raw = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y0 + y) * img.width + (x0 + x)) * 4;
    raw[y * w + x] = img.data[i] - img.data[i + 1];
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += raw[yy * w + xx]; n++; }
    }
    out[y * w + x] = s / n;
  }
  return out;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

/** 원형 윤곽(영역을 못 찾았을 때). */
export function circleOutline(cx: number, cy: number, r: number, n = RAYS): Outline {
  const points: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92]);
  }
  return { points, cx, cy, found: false };
}

/**
 * (cx, cy)와 반지름 r(픽셀) 주변에서 병변 윤곽을 찾는다.
 * 테두리 픽셀의 붉은 기를 배경으로, 중심 근처 가장 붉은 점을 씨앗으로 삼아 그 중간값 이상인 곳을 이어 칠한 뒤
 * 무게중심에서 사방으로 광선을 쏴 바깥 경계를 잡고 부드럽게 다듬는다.
 */
export function outlineLesion(img: Pixels, cx: number, cy: number, r: number): Outline {
  const half = Math.max(8, Math.min(160, Math.round(r * 1.8)));
  const x0 = Math.max(0, Math.round(cx) - half), y0 = Math.max(0, Math.round(cy) - half);
  const x1 = Math.min(img.width - 1, Math.round(cx) + half), y1 = Math.min(img.height - 1, Math.round(cy) + half);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const fallback = circleOutline(cx, cy, Math.max(4, r));
  if (w < 6 || h < 6) return fallback;

  const red = rednessMap(img, x0, y0, w, h);
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(red[x], red[(h - 1) * w + x]);
  for (let y = 0; y < h; y++) border.push(red[y * w], red[y * w + w - 1]);
  const bg = median(border);

  let seed = -1, peak = -Infinity;
  const reach = Math.max(3, r * 0.7);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x0 + x - cx, y0 + y - cy);
    if (d <= reach && red[y * w + x] > peak) { peak = red[y * w + x]; seed = y * w + x; }
  }
  if (seed < 0 || peak - bg < 6) return fallback;

  const t = bg + (peak - bg) * 0.45;
  const mask = new Uint8Array(w * h);
  const stack = [seed];
  mask[seed] = 1;
  let area = 0, sx = 0, sy = 0, edge = 0;
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p - x) / w;
    area++; sx += x; sy += y;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge++;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const q = yy * w + xx;
      if (!mask[q] && red[q] >= t) { mask[q] = 1; stack.push(q); }
    }
  }
  // 너무 작거나, 창 테두리에 많이 닿으면(주변 피부 전체가 붉은 경우) 믿기 어렵다.
  if (area < 9 || edge > (w + h) * 0.5 || area > w * h * 0.7) return fallback;

  const mx = sx / area, my = sy / area;
  const radii: number[] = [];
  for (let k = 0; k < RAYS; k++) {
    const a = (k / RAYS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    let last = 0;
    for (let s = 0; s < half * 2; s += 0.5) {
      const x = Math.round(mx + ca * s), y = Math.round(my + sa * s);
      if (x < 0 || y < 0 || x >= w || y >= h) break;
      if (mask[y * w + x]) last = s;
      else if (s - last > 2) break;
    }
    radii.push(Math.max(1.5, last + 0.5));
  }
  const smooth = radii.map((_, k) => (radii[(k + RAYS - 1) % RAYS] + 2 * radii[k] + radii[(k + 1) % RAYS]) / 4);
  const points = smooth.map((rad, k): [number, number] => {
    const a = (k / RAYS) * Math.PI * 2;
    return [x0 + mx + Math.cos(a) * rad, y0 + my + Math.sin(a) * rad];
  });
  return { points, cx: x0 + mx, cy: y0 + my, found: true };
}

/** 윤곽 점들을 지나는 부드러운 닫힌 SVG 경로(중점을 잇는 2차 곡선). */
export function outlinePath(points: [number, number][]): string {
  if (points.length < 3) return "";
  const mid = (a: [number, number], b: [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const f = (n: number) => n.toFixed(1);
  const start = mid(points[points.length - 1], points[0]);
  let d = `M${f(start[0])} ${f(start[1])}`;
  for (let i = 0; i < points.length; i++) {
    const m = mid(points[i], points[(i + 1) % points.length]);
    d += ` Q${f(points[i][0])} ${f(points[i][1])} ${f(m[0])} ${f(m[1])}`;
  }
  return d + " Z";
}

export function bounds(points: [number, number][]) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
