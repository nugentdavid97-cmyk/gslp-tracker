// Generates the app icons (a barbell on a dark rounded square) with no dependencies.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

function png(size, draw) {
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a] = draw(x / size, y / size);
    px.set([r, g, b, a], (y * size + x) * 4);
  }
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Neutral so it suits every colour choice: light grey plates on a mid-grey bar.
const BG = [14, 15, 18, 255], PLATE = [229, 231, 235, 255], GREY = [138, 143, 152, 255];
const inRect = (u, v, x0, y0, x1, y1) => u >= x0 && u <= x1 && v >= y0 && v <= y1;
function draw(u, v) {
  if (inRect(u, v, 0.14, 0.485, 0.86, 0.515)) return GREY;          // bar
  if (inRect(u, v, 0.22, 0.30, 0.30, 0.70) || inRect(u, v, 0.70, 0.30, 0.78, 0.70)) return PLATE; // big plates
  if (inRect(u, v, 0.31, 0.37, 0.36, 0.63) || inRect(u, v, 0.64, 0.37, 0.69, 0.63)) return PLATE; // small plates
  return BG;
}
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon-180', 180]]) {
  writeFileSync(`public/icons/${name}.png`, png(size, draw));
}
console.log('icons written');
