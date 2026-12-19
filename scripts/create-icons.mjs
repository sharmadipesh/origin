import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
await mkdir('public/icons', { recursive: true });
const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 40 40"><rect width="40" height="40" rx="11" fill="#263c2f"/><path d="M11 20a9 9 0 0 1 14.6-7M29 20a9 9 0 0 1-14.6 7" stroke="#c2f593" stroke-width="3" stroke-linecap="round" fill="none"/><path d="m21 10 5 3-3 5M19 30l-5-3 3-5" stroke="#c2f593" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;
for (const size of [16, 32, 48, 128])
  await sharp(Buffer.from(logo)).resize(size, size).png().toFile(`public/icons/${size}.png`);
console.log('Generated local extension icons.');
