process.env.NODE_ENV = 'test';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const request = require('supertest');

const { detectImageSignature } = require('../src/utils/imageSignature');
const { escapeRegex } = require('../src/utils/regex');
const { formatMinorCurrency } = require('../src/utils/currency');
const { createAuthRateLimiter } = require('../src/middleware/rateLimitMiddleware');

test('imageSignature detects valid JPEG, PNG, and WebP headers and rejects SVG/text/EXE', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'img-sig-test-'));

  try {
    const pngPath = path.join(tmpDir, 'valid.png');
    fs.writeFileSync(pngPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]));
    assert.deepEqual(await detectImageSignature(pngPath), {
      mimeType: 'image/png',
      extension: '.png',
    });

    const jpgPath = path.join(tmpDir, 'valid.jpg');
    fs.writeFileSync(jpgPath, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]));
    assert.deepEqual(await detectImageSignature(jpgPath), {
      mimeType: 'image/jpeg',
      extension: '.jpg',
    });

    const webpPath = path.join(tmpDir, 'valid.webp');
    fs.writeFileSync(webpPath, Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'binary'));
    assert.deepEqual(await detectImageSignature(webpPath), {
      mimeType: 'image/webp',
      extension: '.webp',
    });

    const svgPath = path.join(tmpDir, 'evil.svg');
    fs.writeFileSync(svgPath, '<svg><script>alert(1)</script></svg>');
    assert.equal(await detectImageSignature(svgPath), null);

    const exePath = path.join(tmpDir, 'spoof.png');
    fs.writeFileSync(exePath, 'MZ\x90\x00\x03\x00\x00\x00');
    assert.equal(await detectImageSignature(exePath), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('escapeRegex neutralizes regex metacharacters and formatMinorCurrency formats minor units', () => {
  assert.equal(escapeRegex('c++ (2nd ed.) [test]?*'), 'c\\+\\+ \\(2nd ed\\.\\) \\[test\\]\\?\\*');
  assert.equal(formatMinorCurrency(15000, 'LKR'), 'LKR 150.00');
  assert.equal(formatMinorCurrency(0, 'LKR'), 'LKR 0.00');
});

test('auth rate limiter returns HTTP 429 once limit is exceeded', async () => {
  const prevDisable = process.env.DISABLE_RATE_LIMIT_FOR_TESTS;
  const prevMax = process.env.AUTH_RATE_LIMIT_MAX;
  process.env.DISABLE_RATE_LIMIT_FOR_TESTS = 'false';
  process.env.AUTH_RATE_LIMIT_MAX = '2';

  try {
    const miniApp = express();
    miniApp.post('/login', createAuthRateLimiter(), (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const r1 = await request(miniApp).post('/login');
    const r2 = await request(miniApp).post('/login');
    const r3 = await request(miniApp).post('/login');

    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r3.status, 429);
    assert.equal(r3.body.code, 'TOO_MANY_REQUESTS');
  } finally {
    if (prevDisable === undefined) delete process.env.DISABLE_RATE_LIMIT_FOR_TESTS;
    else process.env.DISABLE_RATE_LIMIT_FOR_TESTS = prevDisable;

    if (prevMax === undefined) delete process.env.AUTH_RATE_LIMIT_MAX;
    else process.env.AUTH_RATE_LIMIT_MAX = prevMax;
  }
});
