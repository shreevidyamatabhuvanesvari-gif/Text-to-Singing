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
  const firstIfdText = (tag) => typeof first.get(tag) === "string" ? first.get(tag) : null;
  if (!exif) {
    return {
      cameraMake: firstIfdText(0x010f),
      cameraModel: firstIfdText(0x0110),
      takenOn: null,
      takenOnDetails: {
        dateTimeOriginal: null,
        subSecond: null,
        offset: null,
        dateTimeDigitized: null,
        digitizedSubSecond: null,
        digitizedOffset: null,
        fileDateTime: firstIfdText(0x0132),
        imageUniqueId: null
      },
      cameraSettings: {},
      lens: { make: null, model: null, specification: null },
      exifPresent: true
    };
  }

  const readValue = (tag) => exif.get(tag);
  const readNumber = (tag) => {
    const value = readValue(tag);
    return Array.isArray(value) ? value[0] : value;
  };
  const readText = (tag) => {
    const value = readValue(tag);
    return typeof value === "string" && value.length ? value : null;
  };
  const formatRationalTag = (tag, suffix = "") => {
    const value = readNumber(tag);
    return Number.isFinite(value) ? cleanNumber(value) + suffix : null;
  };
  const enumText = (tag, choices) => {
    const value = readNumber(tag);
    return Number.isFinite(value) && Object.prototype.hasOwnProperty.call(choices, value)
      ? choices[value]
      : null;
  };
  const exposure = readNumber(0x829a);
  const shutterApex = readNumber(0x9201);
  const fNumber = readNumber(0x829d);
  const apertureApex = readNumber(0x9202);
  const focal = readNumber(0x920a);
  const iso = readNumber(0x8827) ?? readNumber(0x8833);
  const seconds = Number.isFinite(exposure) && exposure > 0
    ? exposure
    : (Number.isFinite(shutterApex) ? Math.pow(2, -shutterApex) : null);
  const aperture = Number.isFinite(fNumber) && fNumber > 0
    ? fNumber
    : (Number.isFinite(apertureApex) ? Math.pow(2, apertureApex / 2) : null);

  const cameraSettings = {
    aperture: Number.isFinite(aperture) ? "f/" + cleanNumber(aperture) : null,
    shutterSpeed: Number.isFinite(seconds) ? exposureLabel(seconds) : null,
    iso: Number.isFinite(iso) ? Math.round(iso) : null,
    focalLength: Number.isFinite(focal) ? cleanNumber(focal) + " mm" : null,
    focalLength35mm: formatRationalTag(0xa405, " mm"),
    exposureProgram: enumText(0x8822, {
      0: "Not defined", 1: "Manual", 2: "Normal program", 3: "Aperture priority",
      4: "Shutter priority", 5: "Creative program", 6: "Action program",
      7: "Portrait mode", 8: "Landscape mode"
    }),
    meteringMode: enumText(0x9207, {
      0: "Unknown", 1: "Average", 2: "Center-weighted average", 3: "Spot",
      4: "Multi-spot", 5: "Pattern", 6: "Partial", 255: "Other"
    }),
    flash: (() => {
      const value = readNumber(0x9209);
      if (!Number.isFinite(value)) return null;
      const fired = Boolean(value & 1);
      const returnStatus = (value >> 1) & 3;
      const mode = (value >> 3) & 3;
      const parts = [fired ? "Fired" : "Did not fire"];
      if (returnStatus === 2) parts.push("return detected");
      else if (returnStatus === 3) parts.push("return not detected");
      if (mode === 1) parts.push("compulsory flash");
      else if (mode === 2) parts.push("compulsory suppression");
      else if (mode === 3) parts.push("automatic mode");
      return parts.join(", ");
    })(),
    exposureBias: formatRationalTag(0x9204, " EV"),
    brightness: formatRationalTag(0x9203, " EV"),
    maxAperture: (() => {
      const value = readNumber(0x9205);
      return Number.isFinite(value) ? "f/" + cleanNumber(Math.pow(2, value / 2)) : null;
    })(),
    subjectDistance: (() => {
      const value = readNumber(0x9206);
      if (!Number.isFinite(value) || value < 0) return null;
      return value >= 65535 ? "Unknown" : cleanNumber(value) + " m";
    })(),
    lightSource: enumText(0x9208, {
      0: "Unknown", 1: "Daylight", 2: "Fluorescent", 3: "Tungsten",
      4: "Flash", 9: "Fine weather", 10: "Cloudy", 11: "Shade",
      12: "Daylight fluorescent", 13: "Day white fluorescent",
      14: "Cool white fluorescent", 15: "White fluorescent",
      16: "Warm white fluorescent", 17: "Standard light A",
      18: "Standard light B", 19: "Standard light C",
      20: "D55", 21: "D65", 22: "D75", 23: "D50", 24: "ISO studio tungsten"
    }),
    whiteBalance: enumText(0xa403, { 0: "Auto", 1: "Manual" }),
    digitalZoom: (() => {
      const value = readNumber(0xa404);
      return Number.isFinite(value) ? cleanNumber(value) + "×" : null;
    })(),
    sceneCaptureType: enumText(0xa406, {
      0: "Standard", 1: "Landscape", 2: "Portrait", 3: "Night scene"
    }),
    gainControl: enumText(0xa407, {
      0: "None", 1: "Low gain up", 2: "High gain up",
      3: "Low gain down", 4: "High gain down"
    }),
    contrast: enumText(0xa408, { 0: "Normal", 1: "Soft", 2: "Hard" }),
    saturation: enumText(0xa409, { 0: "Normal", 1: "Low", 2: "High" }),
    sharpness: enumText(0xa40a, { 0: "Normal", 1: "Soft", 2: "Hard" }),
    sensingMethod: enumText(0xa217, {
      1: "Not defined", 2: "One-chip color area", 3: "Two-chip color area",
      4: "Three-chip color area", 5: "Color sequential area",
      7: "Trilinear sensor", 8: "Color sequential linear sensor"
    }),
    colorSpace: enumText(0xa001, { 1: "sRGB", 2: "Adobe RGB", 65535: "Uncalibrated" }),
    focalPlaneXResolution: formatRationalTag(0xa20e),
    focalPlaneYResolution: formatRationalTag(0xa20f),
    focalPlaneResolutionUnit: enumText(0xa210, { 2: "inches", 3: "centimeters", 4: "millimeters", 5: "micrometers" }),
    exposureMode: enumText(0xa402, { 0: "Auto exposure", 1: "Manual exposure", 2: "Auto bracket" }),
    customRendered: enumText(0xa401, { 0: "Normal process", 1: "Custom process" }),
    subjectDistanceRange: enumText(0xa40c, { 0: "Unknown", 1: "Macro", 2: "Close view", 3: "Distant view" }),
    sensitivityType: enumText(0x8830, {
      0: "Unknown", 1: "Standard output sensitivity",
      2: "Recommended exposure index", 3: "ISO speed",
      4: "Standard output sensitivity and recommended exposure index",
      5: "Standard output sensitivity and ISO speed",
      6: "Recommended exposure index and ISO speed",
      7: "Standard output sensitivity, recommended exposure index and ISO speed"
    }),
    recommendedExposureIndex: formatRationalTag(0x8832),
    standardOutputSensitivity: formatRationalTag(0x8831),
    isoSpeed: formatRationalTag(0x8833)
  };
  const takenOnDetails = {
    dateTimeOriginal: readText(0x9003),
    subSecond: readText(0x9291),
    offset: readText(0x9011),
    dateTimeDigitized: readText(0x9004),
    digitizedSubSecond: readText(0x9292),
    digitizedOffset: readText(0x9012),
    fileDateTime: firstIfdText(0x0132),
    imageUniqueId: readText(0xa420)
  };
  const lens = {
    make: readText(0xa433),
    model: readText(0xa434),
    specification: (() => {
      const values = readValue(0xa432);
      return Array.isArray(values) && values.length >= 4
        ? values.map((value) => cleanNumber(value)).join("–") + " mm"
        : null;
    })()
  };

  return {
    cameraMake: firstIfdText(0x010f),
    cameraModel: firstIfdText(0x0110),
    takenOn: takenOnDetails.dateTimeOriginal,
    takenOnDetails,
    cameraSettings,
    lens,
    exifPresent: true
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
    takenOnDetails: Object.freeze(exif ? exif.takenOnDetails : {
      dateTimeOriginal: null, subSecond: null, offset: null,
      dateTimeDigitized: null, digitizedSubSecond: null, digitizedOffset: null,
      fileDateTime: null, imageUniqueId: null
    }),
    cameraSettings: Object.freeze(exif ? exif.cameraSettings : { aperture: null, shutterSpeed: null, iso: null, focalLength: null, focalLength35mm: null, exposureProgram: null, meteringMode: null, flash: null, exposureBias: null, brightness: null, maxAperture: null, subjectDistance: null, lightSource: null, whiteBalance: null, digitalZoom: null, sceneCaptureType: null, gainControl: null, contrast: null, saturation: null, sharpness: null, sensingMethod: null, colorSpace: null, focalPlaneXResolution: null, focalPlaneYResolution: null, focalPlaneResolutionUnit: null, exposureMode: null, customRendered: null, subjectDistanceRange: null, sensitivityType: null, recommendedExposureIndex: null, standardOutputSensitivity: null, isoSpeed: null }),
    lens: Object.freeze(exif ? exif.lens : { make: null, model: null, specification: null }),
    exifPresent: Boolean(exif && exif.exifPresent),
  });
}
