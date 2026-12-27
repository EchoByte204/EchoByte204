import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export const portraitGrid = 40;
const area = portraitGrid ** 2;
const position = (index) => [index % portraitGrid, Math.floor(index / portraitGrid)];
const offset = (x, y) => y * portraitGrid + x;

function inside(x, y, polygon) {
  let result = false;
  for (let index = 0; index < polygon.length; index++) {
    const [ax, ay] = polygon[index];
    const [bx, by] = polygon[(index + 1) % polygon.length];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) result = !result;
  }
  return result;
}

function background(pixels) {
  const edges = Array.from({ length: area }, (_, index) => index).filter((index) => {
    const [x, y] = position(index);
    return x === 0 || y === 0 || x === portraitGrid - 1 || y === portraitGrid - 1;
  });
  const median = [0, 1, 2].map((channel) => {
    const values = edges.map((index) => pixels[index * 4 + channel]).sort((left, right) => left - right);
    return values[Math.floor(values.length / 2)];
  });
  const plain = new Set();
  const queue = [...edges];
  for (let index = 0; index < queue.length; index++) {
    const point = queue[index];
    if (plain.has(point)) continue;
    const candidate = pixels.subarray(point * 4, point * 4 + 4);
    if (candidate[3] >= 128 && Math.hypot(...median.map((value, channel) => value - candidate[channel])) > 48) continue;

    plain.add(point);
    const [x, y] = position(point);
    for (const [nextX, nextY] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nextX >= 0 && nextY >= 0 && nextX < portraitGrid && nextY < portraitGrid) {
        queue.push(offset(nextX, nextY));
      }
    }
  }
  return plain;
}

function cellLightness(pixels, x, y, samples, outline) {
  const width = portraitGrid * samples;
  let coverage = 0;
  let lightness = 0;
  for (let row = y * samples; row < (y + 1) * samples; row++) {
    for (let col = x * samples; col < (x + 1) * samples; col++) {
      const index = (row * width + col) * 4;
      if (pixels[index + 3] < 128 || (outline && !inside((col + 0.5) / width, (row + 0.5) / width, outline))) continue;
      coverage++;
      lightness += 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2];
    }
  }
  return coverage > samples ** 2 / 2 ? lightness / coverage : null;
}

function sharpenLightness(cells, { x, y, lightness }) {
  let total = 0;
  let count = 0;
  for (let row = Math.max(0, y - 1); row <= Math.min(portraitGrid - 1, y + 1); row++) {
    for (let col = Math.max(0, x - 1); col <= Math.min(portraitGrid - 1, x + 1); col++) {
      const neighbor = cells[offset(col, row)].lightness;
      if (neighbor === null) continue;
      total += neighbor;
      count++;
    }
  }
  return lightness + 0.75 * (lightness - total / count);
}

export async function loadPortrait(photo) {
  if (!photo?.path) return [];
  const location = new URL(photo.path, import.meta.url);
  const source = sharp(fileURLToPath(location)).autoOrient().toColourspace('srgb').ensureAlpha();
  if (photo.crop) source.extract(photo.crop);
  const { outline } = photo;
  // Sample the outline before averaging so background colors cannot spill into edge tiles.
  const samples = outline ? 5 : 1;
  const width = portraitGrid * samples;
  const pixels = await source.resize(width, width, { fit: 'cover', position: sharp.strategy.attention, kernel: 'mitchell' })
    .raw().toBuffer();
  const plain = outline ? null : background(pixels);
  const cells = Array.from({ length: area }, (_, index) => {
    const [x, y] = position(index);
    return { x, y, lightness: plain?.has(index) ? null : cellLightness(pixels, x, y, samples, outline) };
  });
  const values = cells.filter((cell) => cell.lightness !== null).map((cell) => cell.lightness).sort((a, b) => a - b);
  if (!values.length) return cells;
  const min = values[Math.floor(values.length * 0.045)];
  const max = values[Math.floor(values.length * 0.94)];
  for (const cell of cells) {
    if (cell.lightness === null) continue;
    // Bring out facial details at the final tile size using only foreground neighbors.
    const detail = sharpenLightness(cells, cell);
    const tone = Math.min(1, Math.max(0, (detail - min) / Math.max(1, max - min)));
    cell.shade = Math.round(6 * tone ** 0.75);
  }
  return cells;
}

// Each number is one five-bit row of a 5×7 letter.
const alphabet = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31], J: [7, 2, 2, 2, 18, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
};

export function namePixels(name) {
  return [...name.toUpperCase()].flatMap((letter, index) => alphabet[letter].flatMap((bits, y) => {
    const row = [];
    for (let x = 0; x < 5; x++) {
      if (bits & (16 >> x)) row.push({ x: index * 6 + x, y });
    }
    return row;
  }));
}
