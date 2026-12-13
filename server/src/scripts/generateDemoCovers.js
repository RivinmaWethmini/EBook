const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const BOOK_SEED_DATA = require('./bookSeedData');

const OUTPUT_DIR = path.join(__dirname, 'demo-covers');
const WIDTH = 300;
const HEIGHT = 420;

// Precompute CRC32 table for valid PNG chunks.
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgbData) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type: None
    rgbData.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function fillRect(buf, x0, y0, w, h, color) {
  const [r, g, b] = color;
  const maxX = Math.min(WIDTH, x0 + w);
  const maxY = Math.min(HEIGHT, y0 + h);
  for (let y = Math.max(0, y0); y < maxY; y += 1) {
    for (let x = Math.max(0, x0); x < maxX; x += 1) {
      const idx = (y * WIDTH + x) * 3;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
    }
  }
}

function fillCircle(buf, cx, cy, radius, color) {
  const [r, g, b] = color;
  const rSq = radius * radius;
  for (let y = Math.max(0, cy - radius); y <= Math.min(HEIGHT - 1, cy + radius); y += 1) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(WIDTH - 1, cx + radius); x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= rSq) {
        const idx = (y * WIDTH + x) * 3;
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
      }
    }
  }
}

function drawBookCover(book, index) {
  const buf = Buffer.alloc(WIDTH * HEIGHT * 3);
  const { bg, spine, accent, trim } = book.palette;

  // Base cloth cover background
  fillRect(buf, 0, 0, WIDTH, HEIGHT, bg);

  // Left book spine and hinge groove
  fillRect(buf, 0, 0, 28, HEIGHT, spine);
  fillRect(buf, 28, 0, 3, HEIGHT, trim);

  // Classic editorial inner frame
  fillRect(buf, 46, 26, WIDTH - 64, 2, trim);
  fillRect(buf, 46, HEIGHT - 28, WIDTH - 64, 2, trim);
  fillRect(buf, 46, 26, 2, HEIGHT - 54, trim);
  fillRect(buf, WIDTH - 20, 26, 2, HEIGHT - 54, trim);

  // Title plaque band (paper cream card)
  fillRect(buf, 62, 54, WIDTH - 96, 110, [243, 238, 227]);
  fillRect(buf, 62, 54, WIDTH - 96, 5, accent);
  fillRect(buf, 78, 86, WIDTH - 128, 6, [17, 17, 17]);
  fillRect(buf, 78, 102, WIDTH - 156, 6, [17, 17, 17]);
  fillRect(buf, 78, 130, 82, 4, accent);

  // Category-specific geometric emblem in the lower half
  const cx = Math.floor((46 + WIDTH - 18) / 2);
  const cy = 278;

  if (book.category === 'Academic') {
    // Stacked geometric grid bars
    for (let row = 0; row < 3; row += 1) {
      fillRect(buf, cx - 54, cy - 36 + row * 28, 108, 14, row === 1 ? accent : trim);
    }
  } else if (book.category === 'Fiction') {
    // Concentric medallion
    fillCircle(buf, cx, cy, 48, trim);
    fillCircle(buf, cx, cy, 38, bg);
    fillCircle(buf, cx, cy, 22, accent);
  } else if (book.category === 'Non-Fiction') {
    // Architectural columns + horizon bar
    fillRect(buf, cx - 58, cy + 32, 116, 6, trim);
    fillRect(buf, cx - 44, cy - 34, 16, 60, trim);
    fillRect(buf, cx - 8, cy - 48, 16, 74, accent);
    fillRect(buf, cx + 28, cy - 24, 16, 50, trim);
  } else {
    // Comics: bold graphic panels
    fillRect(buf, cx - 56, cy - 42, 50, 40, trim);
    fillRect(buf, cx + 4, cy - 42, 52, 40, accent);
    fillRect(buf, cx - 56, cy + 6, 112, 34, [243, 238, 227]);
    fillRect(buf, cx - 46, cy + 16, 70, 6, [17, 17, 17]);
  }

  // Subtle edition stripe at bottom varying slightly per book
  const stripeOffset = (index % 3) * 14;
  fillRect(buf, 62 + stripeOffset, HEIGHT - 54, WIDTH - 96 - stripeOffset * 2, 4, accent);

  return encodePng(WIDTH, HEIGHT, buf);
}

function generateAllDemoCovers() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const generated = [];

  BOOK_SEED_DATA.forEach((book, index) => {
    const filePath = path.join(OUTPUT_DIR, `${book.slug}.png`);
    const pngBuffer = drawBookCover(book, index);
    fs.writeFileSync(filePath, pngBuffer);
    generated.push(filePath);
  });

  return generated;
}

if (require.main === module) {
  const files = generateAllDemoCovers();
  console.log(`Generated ${files.length} original demo cover PNG files in ${OUTPUT_DIR}`);
}

module.exports = {
  OUTPUT_DIR,
  generateAllDemoCovers,
};
