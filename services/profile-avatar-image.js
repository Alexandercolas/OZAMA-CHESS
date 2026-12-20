'use strict';

const MAX_PROFILE_AVATAR_BYTES = 320 * 1024;
const MAX_PROFILE_AVATAR_DIMENSION = 8192;
const MAX_PROFILE_AVATAR_PIXELS = 24_000_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function validDimensions(width, height) {
  return Number.isInteger(width)
    && Number.isInteger(height)
    && width > 0
    && height > 0
    && width <= MAX_PROFILE_AVATAR_DIMENSION
    && height <= MAX_PROFILE_AVATAR_DIMENSION
    && width * height <= MAX_PROFILE_AVATAR_PIXELS;
}

function validPng(bytes) {
  if (bytes.length < 57 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return false;
  let offset = 8;
  let width = 0;
  let height = 0;
  let sawHeader = false;
  let sawImageData = false;
  while (offset + 12 <= bytes.length) {
    const chunkLength = bytes.readUInt32BE(offset);
    const chunkEnd = offset + chunkLength + 12;
    if (chunkEnd > bytes.length) return false;
    const chunkType = bytes.toString('ascii', offset + 4, offset + 8);
    if (!sawHeader) {
      if (chunkType !== 'IHDR' || chunkLength !== 13) return false;
      width = bytes.readUInt32BE(offset + 8);
      height = bytes.readUInt32BE(offset + 12);
      sawHeader = true;
    } else if (chunkType === 'IHDR') {
      return false;
    }
    if (chunkType === 'IDAT' && chunkLength > 0) sawImageData = true;
    offset = chunkEnd;
    if (chunkType === 'IEND') {
      return chunkLength === 0
        && offset === bytes.length
        && sawImageData
        && validDimensions(width, height);
    }
  }
  return false;
}

function jpegDimensions(bytes) {
  if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) return null;
  const frameMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset < bytes.length - 2) {
    if (bytes[offset] !== 0xff) return null;
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) return null;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;
    const segmentLength = bytes.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
    if (frameMarkers.has(marker)) {
      if (segmentLength < 8) return null;
      return { width: bytes.readUInt16BE(offset + 5), height: bytes.readUInt16BE(offset + 3) };
    }
    offset += segmentLength;
  }
  return null;
}

function validJpeg(bytes) {
  const dimensions = jpegDimensions(bytes);
  return Boolean(dimensions && validDimensions(dimensions.width, dimensions.height));
}

function webpDimensions(bytes) {
  if (bytes.length < 30 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') return null;
  if (bytes.readUInt32LE(4) + 8 !== bytes.length) return null;
  const chunkType = bytes.toString('ascii', 12, 16);
  const chunkLength = bytes.readUInt32LE(16);
  if (chunkLength + 20 > bytes.length) return null;
  if (chunkType === 'VP8X' && chunkLength >= 10) {
    return {
      width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16),
      height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16),
    };
  }
  if (chunkType === 'VP8 ' && chunkLength >= 10 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  if (chunkType === 'VP8L' && chunkLength >= 5 && bytes[20] === 0x2f) {
    return {
      width: 1 + bytes[21] + ((bytes[22] & 0x3f) << 8),
      height: 1 + (bytes[22] >> 6) + (bytes[23] << 2) + ((bytes[24] & 0x0f) << 10),
    };
  }
  return null;
}

function validWebp(bytes) {
  const dimensions = webpDimensions(bytes);
  return Boolean(dimensions && validDimensions(dimensions.width, dimensions.height));
}

function isValidProfileAvatarImage(value) {
  if (value === '') return true;
  if (typeof value !== 'string' || value.length > 450_000) return false;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const payload = match[2];
  if (payload.length % 4 !== 0) return false;
  const bytes = Buffer.from(payload, 'base64');
  if (!bytes.length || bytes.length > MAX_PROFILE_AVATAR_BYTES || bytes.toString('base64') !== payload) return false;
  if (match[1] === 'png') return validPng(bytes);
  if (match[1] === 'jpeg') return validJpeg(bytes);
  return validWebp(bytes);
}

module.exports = { MAX_PROFILE_AVATAR_BYTES, isValidProfileAvatarImage };
