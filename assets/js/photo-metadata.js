/* PURE-PRODUCTION-LEVEL-5
 * Read truthful image metadata without modifying the source File/Blob.
 * Missing EXIF fields remain null; no camera facts are inferred or fabricated.
 */
const MAX_ENTRIES = 2048;

function bytesEqual(bytes, offset, expected) {
  return offset >= 0 && offset + expected.length <= bytes.length &&
    expected.every((value, index) => bytes[offset + index] === value);
}

function ascii(bytes, offset, length) {
  let value = "";
  const end = Math.min(bytes.length, offset + length);
  for (let index = offset; index < end && bytes[index] !== 0; index += 1) {
    value += String.fromCharCode(bytes[index]);
  }
  return value.trim();
}

function mimeType(bytes, declared) {
  if (declared && declared !== "application/octet-stream") return declared.toLowerCase();
  if (bytesEqual(bytes, 0, [255, 216, 255])) return "image/jpeg";
  if (bytesEqual(bytes, 0, [137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image/webp";
  if (["GIF87a", "GIF89a"].includes(ascii(bytes, 0, 6))) return "image/gif";
  if (bytesEqual(bytes, 0, [73, 73, 42, 0]) || bytesEqual(bytes, 0, [77, 77, 0, 42])) return "image/tiff";
  return declared || "application/octet-stream";
}

function jpegExif(bytes) {
  if (!bytesEqual(bytes, 0, [255, 216])) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 255) break;
    while (bytes[offset] === 255) offset += 1;
    const marker = bytes[offset++];
    if (marker === 217 || marker === 218) break;
    if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
    if (offset + 2 > bytes.length) break;
    const length = (bytes[offset] << 8) | bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) break;
    const start = offset + 2;
    const end = offset + length;
    if (marker === 225 && bytesEqual(bytes, start, [69, 120, 105, 102, 0, 0])) return bytes.subarray(start + 6, end);
    offset = end;
  }
  return null;
}

function pngExif(bytes) {
  if (!bytesEqual(bytes, 0, [137, 80, 78, 71, 13, 10, 26, 10])) return null;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4);
    const size = view.getUint32(0, false);
    const type = ascii(bytes, offset + 4, 4);
    const start = offset + 8;
    if (start + size + 4 > bytes.length) break;
    if (type === "eXIf") return bytes.subarray(start, start + size);
    if (type === "IDAT" || type === "IEND") break;
    offset = start + size + 4;
  }
  return null;
}

function webpExif(bytes) {
  if (ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") return null;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset, 4);
    const size = new DataView(bytes.buffer, bytes.byteOffset + offset + 4, 4).getUint32(0, true);
    const start = offset + 8;
    if (start + size > bytes.length) break;
    if (type === "EXIF") {
      const payload = bytes.subarray(start, start + size);
      return bytesEqual(payload, 0, [69, 120, 105, 102, 0, 0]) ? payload.subarray(6) : payload;
    }
    offset = start + size + (size & 1);
  }
  return null;
}

function parseTiff(bytes) {
  if (!bytes || bytes.length < 8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const order = ascii(bytes, 0, 2);
  if (order !== "II" && order !== "MM") return null;
  const little = order === "II";
  const safe = (offset, size) => Number.isInteger(offset) && offset >= 0 && size >= 0 && offset + size <= view.byteLength;
  if (!safe(2, 2) || view.getUint16(2, little) !== 42) return null;

  function scalar(type, offset) {
    if (type === 1 || type === 7) return safe(offset, 1) ? view.getUint8(offset) : null;
    if (type === 3) return safe(offset, 2) ? view.getUint16(offset, little) : null;
    if (type === 4) return safe(offset, 4) ? view.getUint32(offset, little) : null;
    if (type === 5 || type === 10) {
      if (!safe(offset, 8)) return null;
      const numerator = type === 5 ? view.getUint32(offset, little) : view.getInt32(offset, little);
      const denominator = type === 5 ? view.getUint32(offset + 4, little) : view.getInt32(offset + 4, little);
      return denominator ? numerator / denominator : null;
    }
    if (type === 9) return safe(offset, 4) ? view.getInt32(offset, little) : null;
    return null;
  }

  function ifd(offset) {
    if (!safe(offset, 2)) return null;
    const count = Math.min(view.getUint16(offset, little), MAX_ENTRIES);
    if (!safe(offset + 2, count * 12 + 4)) return null;
    const tags = new Map();
    for (let index = 0; index < count; index += 1) {
      const entry = offset + 2 + index * 12;
      const tag = view.getUint16(entry, little);
      const type = view.getUint16(entry + 2, little);
      const itemCount = view.getUint32(entry + 4, little);
      const unit = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 })[type];
      if (!unit || itemCount > 4096) { tags.set(tag, null); continue; }
      const total = unit * itemCount;
      const valueOffset = total <= 4 ? entry + 8 : (safe(entry + 8, 4) ? view.getUint32(entry + 8, little) : -1);
      if (!safe(valueOffset, total)) { tags.set(tag, null); continue; }
      if (type === 2) { tags.set(tag, ascii(bytes, valueOffset, total)); continue; }
      if (itemCount === 1) { tags.set(tag, scalar(type, valueOffset)); continue; }
      const values = [];
      for (let item = 0; item < itemCount; item += 1) {
        const value = scalar(type, valueOffset + item * unit);
        if (value === null) break;
        values.push(value);
      }
      tags.set(tag, values.length === itemCount ? values : null);
    }
    return tags;
  }

  const first = ifd(view.getUint32(4, little));
  if (!first) return null;
  const exifPointer = first.get(0x8769);
  const exif = Number.isInteger(exifPointer) ? ifd(exifPointer) : null;
  if (!exif) return { cameraMake: first.get(0x010f) || null, cameraModel: first.get(0x0110) || null, takenOn: null, cameraSettings: {}, exifPresent: true };

  const readNumber = (tag) => {
    const value = exif.get(tag);
    return Array.isArray(value) ? value[0] : value;
  };
  const exposure = readNumber(0x829a);
  const shutterApex = readNumber(0x9201);
  const fNumber = readNumber(0x829d);
  const apertureApex = readNumber(0x9202);
  const focal = readNumber(0x920a);
  const iso = readNumber(0x8827) ?? readNumber(0x8833);
  const seconds = Number.isFinite(exposure) ? exposure : (Number.isFinite(shutterApex) ? Math.pow(2, -shutterApex) : null);
  const aperture = Number.isFinite(fNumber) ? fNumber : (Number.isFinite(apertureApex) ? Math.pow(2, apertureApex / 2) : null);
  return {
    cameraMake: first.get(0x010f) || null,
    cameraModel: first.get(0x0110) || null,
    takenOn: typeof exif.get(0x9003) === "string" ? exif.get(0x9003) : null,
    cameraSettings: {
      aperture: Number.isFinite(aperture) ? "f/" + cleanNumber(aperture) : null,
      shutterSpeed: Number.isFinite(seconds) ? exposureLabel(seconds) : null,
      focalLength: Number.isFinite(focal) ? cleanNumber(focal) + " mm" : null,
      iso: Number.isFinite(iso) ? Math.round(iso) : null,
    },
    exifPresent: true,
  };
}

function cleanNumber(value) {
  return Number(value.toFixed(3)).toString();
}

function exposureLabel(seconds) {
  if (!(seconds > 0)) return null;
  if (seconds >= 1) return cleanNumber(seconds) + " s";
  const reciprocal = 1 / seconds;
  const rounded = Math.round(reciprocal);
  return Math.abs(reciprocal - rounded) < 0.015 ? "1/" + rounded + " s" : cleanNumber(seconds) + " s";
}

function dimensions(bytes, kind) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (kind === "image/png" && bytes.length >= 24) return { width: view.getUint32(16, false), height: view.getUint32(20, false) };
  if (kind === "image/gif" && bytes.length >= 10) return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
  if (kind === "image/jpeg" && bytes.length >= 4) {
    let offset = 2;
    const sof = new Set([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207]);
    while (offset + 4 <= bytes.length && bytes[offset] === 255) {
      while (bytes[offset] === 255) offset += 1;
      const marker = bytes[offset++];
      if (marker === 218 || marker === 217) break;
      if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
      const length = view.getUint16(offset, false);
      if (length < 2 || offset + length > bytes.length) break;
      if (sof.has(marker) && length >= 7) return { height: view.getUint16(offset + 3, false), width: view.getUint16(offset + 5, false) };
      offset += length;
    }
  }
  if (kind === "image/webp") {
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const type = ascii(bytes, offset, 4);
      const size = new DataView(bytes.buffer, bytes.byteOffset + offset + 4, 4).getUint32(0, true);
      const start = offset + 8;
      if (start + size > bytes.length) break;
      if (type === "VP8X" && size >= 10) {
        const u24 = (at) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
        return { width: u24(start + 4) + 1, height: u24(start + 7) + 1 };
      }
      if (type === "VP8 " && size >= 10 && bytes[start + 3] === 157 && bytes[start + 4] === 1 && bytes[start + 5] === 42) {
        return { height: view.getUint16(start + 8, true) & 16383, width: view.getUint16(start + 6, true) & 16383 };
      }
      if (type === "VP8L" && size >= 5 && bytes[start] === 47) {
        const b1 = bytes[start + 1], b2 = bytes[start + 2], b3 = bytes[start + 3], b4 = bytes[start + 4];
        return { width: 1 + (((b2 & 63) << 8) | b1), height: 1 + (((b4 & 15) << 10) | (b3 << 2) | ((b2 & 192) >> 6)) };
      }
      offset = start + size + (size & 1);
    }
  }
  return null;
}

/**
 * Reads factual metadata from a browser File or Blob. Never mutates or re-encodes it.
 * Camera fields are null when they are not present in the embedded EXIF data.
 * @param {File|Blob} file
 */
export async function readPhotoMetadata(file) {
  if (!file || typeof file.arrayBuffer !== "function" || !Number.isFinite(file.size)) {
    throw new TypeError("readPhotoMetadata expects a browser File or Blob.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = mimeType(bytes, file.type || "");
  let exifBytes = null;
  if (kind === "image/jpeg") exifBytes = jpegExif(bytes);
  else if (kind === "image/png") exifBytes = pngExif(bytes);
  else if (kind === "image/webp") exifBytes = webpExif(bytes);
  else if (kind === "image/tiff") exifBytes = bytes;
  const exif = parseTiff(exifBytes);
  let imageDimensions = dimensions(bytes, kind);
  if (!imageDimensions && typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      imageDimensions = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
    } catch (_) {
      imageDimensions = null;
    }
  }
  return Object.freeze({
    fileName: typeof file.name === "string" ? file.name : null,
    kind,
    sizeBytes: file.size,
    lastModified: Number.isFinite(file.lastModified) && file.lastModified > 0 ? new Date(file.lastModified) : null,
    dimensions: imageDimensions && imageDimensions.width > 0 && imageDimensions.height > 0 ? Object.freeze(imageDimensions) : null,
    cameraMake: exif ? exif.cameraMake : null,
    cameraModel: exif ? exif.cameraModel : null,
    takenOn: exif ? exif.takenOn : null,
    cameraSettings: Object.freeze(exif ? exif.cameraSettings : { aperture: null, shutterSpeed: null, focalLength: null, iso: null }),
    exifPresent: Boolean(exif && exif.exifPresent),
  });
}
