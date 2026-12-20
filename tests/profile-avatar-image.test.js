'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isValidProfileAvatarImage } = require('../services/profile-avatar-image');

function dataUrl(mime, bytes) {
  return `data:image/${mime};base64,${bytes.toString('base64')}`;
}

function tinyPng(width = 1, height = 1) {
  const bytes = Buffer.alloc(58);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12, 'ascii');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  bytes.writeUInt32BE(1, 33);
  bytes.write('IDAT', 37, 'ascii');
  bytes[41] = 0x78;
  bytes.writeUInt32BE(0, 46);
  bytes.write('IEND', 50, 'ascii');
  return bytes;
}

function tinyJpeg(width = 1, height = 1) {
  const bytes = Buffer.from([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xd9,
  ]);
  return bytes;
}

function tinyWebp(width = 1, height = 1) {
  const bytes = Buffer.alloc(30);
  bytes.write('RIFF', 0, 'ascii');
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WEBP', 8, 'ascii');
  bytes.write('VP8X', 12, 'ascii');
  bytes.writeUInt32LE(10, 16);
  bytes.writeUIntLE(width - 1, 24, 3);
  bytes.writeUIntLE(height - 1, 27, 3);
  return bytes;
}

test('accepts valid PNG, JPEG, and WebP profile images', () => {
  assert.equal(isValidProfileAvatarImage(dataUrl('png', tinyPng())), true);
  assert.equal(isValidProfileAvatarImage(dataUrl('jpeg', tinyJpeg())), true);
  assert.equal(isValidProfileAvatarImage(dataUrl('webp', tinyWebp())), true);
});

test('accepts an empty image so a user can return to an avatar', () => {
  assert.equal(isValidProfileAvatarImage(''), true);
});

test('rejects malformed, spoofed, unsupported, and non-string image values', () => {
  assert.equal(isValidProfileAvatarImage('data:image/png;base64,not-base64!'), false);
  assert.equal(isValidProfileAvatarImage(dataUrl('webp', tinyPng())), false);
  assert.equal(isValidProfileAvatarImage('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidProfileAvatarImage({ type: 'image/png' }), false);
});

test('rejects images with invalid or excessive dimensions and excessive encoded size', () => {
  assert.equal(isValidProfileAvatarImage(dataUrl('png', tinyPng(0, 1))), false);
  assert.equal(isValidProfileAvatarImage(dataUrl('jpeg', tinyJpeg(9000, 1))), false);
  const missingImageData = tinyPng();
  missingImageData.writeUInt32BE(0, 33);
  assert.equal(isValidProfileAvatarImage(dataUrl('png', missingImageData)), false);
  assert.equal(isValidProfileAvatarImage(`data:image/jpeg;base64,${'A'.repeat(440_000)}`), false);
});
