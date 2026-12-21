// Generates the app icons (a barbell on a dark background) with no dependencies.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { iconDraw } from './icon-art.mjs';

function png(size, draw) {
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a] = draw((x + 0.5) / size, (y + 0.5) / size, size);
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

// The Red icon (see icon-art.mjs): big plates inside, small plates outside.
const draw = iconDraw('red');
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon-180', 180]]) {
  writeFileSync(`public/icons/${name}.png`, png(size, draw));
}
console.log('icons written');
