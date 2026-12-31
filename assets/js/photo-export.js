/* PURE-PRODUCTION-LEVEL-5
 * Full-HD photo export. Source capture metadata is carried forward as source
 * information and the exported file is explicitly identified as processed.
 * This module never creates or claims a camera signature / Content Credential.
 */

const FULL_HD_PORTRAIT = Object.freeze({ width: 1080, height: 1920 });
const FULL_HD_LANDSCAPE = Object.freeze({ width: 1920, height: 1080 });

function isPositive(value) {
  return Number.isFinite(value) && value > 0;
}

/**
 * Return a Full-HD minimum canvas while preserving larger camera-native pixels.
 * Inputs already at/above Full HD are exported at their native dimensions;
 * smaller inputs are upscaled to the portrait or landscape Full-HD target.
 * The complete source frame remains visible without crop or stretch.
 */
export function getFullHdLayout(sourceWidth, sourceHeight) {
  if (!isPositive(sourceWidth) || !isPositive(sourceHeight)) {
    throw new TypeError("Source image dimensions must be positive finite numbers.");
  }
  const fullHd = sourceWidth >= sourceHeight ? FULL_HD_LANDSCAPE : FULL_HD_PORTRAIT;
  const preserveNativeResolution =
    sourceWidth >= fullHd.width || sourceHeight >= fullHd.height;
  const width = preserveNativeResolution ? Math.round(sourceWidth) : fullHd.width;
  const height = preserveNativeResolution ? Math.round(sourceHeight) : fullHd.height;
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const drawWidth = Math.max(1, Math.round(sourceWidth * scale));
  const drawHeight = Math.max(1, Math.round(sourceHeight * scale));
  return Object.freeze({
    width,
    height,
    drawWidth,
    drawHeight,
    left: Math.floor((width - drawWidth) / 2),
    top: Math.floor((height - drawHeight) / 2),
  });
}

function safeAscii(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || /[^\x20-\x7e]/.test(trimmed)) return null;
  return trimmed;
}

function asciiBytes(value) {
  const text = safeAscii(value);
  return text ? new TextEncoder().encode(text + "\0") : null;
}

function rational(value, scale = 1000000) {
  if (!isPositive(value) || !isPositive(scale)) return null;
  const denominator = Math.round(scale);
  const numerator = Math.round(value * denominator);
  if (!Number.isSafeInteger(numerator) || numerator < 1 || numerator > 0xffffffff || denominator > 0xffffffff) return null;
  return { numerator, denominator };
}

function parseAperture(value) {
  const match = typeof value === "string" && value.match(/^f\/([0-9]+(?:\.[0-9]+)?)$/i);
  return match ? rational(Number(match[1]), 1000) : null;
}

function parseExposure(value) {
  if (typeof value !== "string") return null;
  const reciprocal = value.match(/^1\/([0-9]+)(?:\s*s)?$/i);
  if (reciprocal) return { numerator: 1, denominator: Number(reciprocal[1]) };
  const decimal = value.match(/^([0-9]+(?:\.[0-9]+)?)\s*s$/i);
  return decimal ? rational(Number(decimal[1]), 1000000) : null;
}

function parseFocalLength(value) {
  if (typeof value !== "string") return null;
  const match = value.match(/^([0-9]+(?:\.[0-9]+)?)\s*mm$/i);
  return match ? rational(Number(match[1]), 1000) : null;
}

function exifEntries(sourceMetadata, exportedAt, width, height) {
  const entries = [];
  const make = asciiBytes(sourceMetadata && sourceMetadata.cameraMake);
  const model = asciiBytes(sourceMetadata && sourceMetadata.cameraModel);
  const sourceCaptureDate = asciiBytes(sourceMetadata && sourceMetadata.takenOn);
  const exportDate = asciiBytes(formatExifDate(exportedAt));
  const captureDetails = sourceMetadata && sourceMetadata.takenOnDetails
    ? sourceMetadata.takenOnDetails
    : {};
  const sourceSubSecond = asciiBytes(captureDetails.subSecond);
  const sourceOffset = asciiBytes(captureDetails.offset);
  const sourceDigitizedDate = asciiBytes(captureDetails.dateTimeDigitized);
  const sourceDigitizedSubSecond = asciiBytes(captureDetails.digitizedSubSecond);
  const sourceDigitizedOffset = asciiBytes(captureDetails.digitizedOffset);
  const sourceImageUniqueId = asciiBytes(captureDetails.imageUniqueId);
  // Capture timestamps and offsets are copied only from the selected source EXIF.
  const software = asciiBytes("Swar-Sadhika Full HD Export");
  const sourceCommentText = sourceCaptureDate
    ? asciiBytes("Source capture: " + sourceMetadata.takenOn)
    : null;
  const sourceComment = sourceCommentText
    ? new Uint8Array([65, 83, 67, 73, 73, 0, 0, 0, ...sourceCommentText])
    : null;
  // Baseline EXIF compatibility fields used by common Android metadata readers.
  const exifVersion = new Uint8Array([48, 50, 51, 50]); // "0232"
  const componentsConfiguration = new Uint8Array([1, 2, 3, 0]); // Y, Cb, Cr
  const flashpixVersion = new Uint8Array([48, 49, 48, 48]); // "0100"

  if (make) entries.push({ tag: 0x010f, type: 2, count: make.length, data: make });
  if (model) entries.push({ tag: 0x0110, type: 2, count: model.length, data: model });
  entries.push({ tag: 0x0131, type: 2, count: software.length, data: software });
  entries.push({ tag: 0x0132, type: 2, count: exportDate.length, data: exportDate });
  entries.push({ tag: 0x0112, type: 3, count: 1, value: 1 });
  entries.push({ tag: 0x8769, type: 4, count: 1, value: 0, pointer: true });

  const captureEntries = [];
  captureEntries.push({ tag: 0x9000, type: 7, count: exifVersion.length, data: exifVersion });
  // Never invent a capture timestamp. If the source EXIF has no capture time,
  // the exported file also has no DateTimeOriginal/DateTimeDigitized value.
  if (sourceCaptureDate) {
    captureEntries.push({ tag: 0x9003, type: 2, count: sourceCaptureDate.length, data: sourceCaptureDate });
  }
  if (sourceDigitizedDate) {
    captureEntries.push({ tag: 0x9004, type: 2, count: sourceDigitizedDate.length, data: sourceDigitizedDate });
  }
  if (sourceOffset) captureEntries.push({ tag: 0x9011, type: 2, count: sourceOffset.length, data: sourceOffset });
  if (sourceDigitizedOffset) captureEntries.push({ tag: 0x9012, type: 2, count: sourceDigitizedOffset.length, data: sourceDigitizedOffset });
  if (sourceSubSecond) captureEntries.push({ tag: 0x9291, type: 2, count: sourceSubSecond.length, data: sourceSubSecond });
  if (sourceDigitizedSubSecond) captureEntries.push({ tag: 0x9292, type: 2, count: sourceDigitizedSubSecond.length, data: sourceDigitizedSubSecond });
  if (sourceImageUniqueId) captureEntries.push({ tag: 0xa420, type: 2, count: sourceImageUniqueId.length, data: sourceImageUniqueId });
  captureEntries.push({ tag: 0x9101, type: 7, count: componentsConfiguration.length, data: componentsConfiguration });
  captureEntries.push({ tag: 0xa000, type: 7, count: flashpixVersion.length, data: flashpixVersion });
  captureEntries.push({ tag: 0xa001, type: 3, count: 1, value: 1 }); // sRGB
  if (sourceComment) captureEntries.push({ tag: 0x9286, type: 7, count: sourceComment.length, data: sourceComment });
  const settings = sourceMetadata && sourceMetadata.cameraSettings ? sourceMetadata.cameraSettings : {};
  const exposure = parseExposure(settings.shutterSpeed);
  const aperture = parseAperture(settings.aperture);
  const focal = parseFocalLength(settings.focalLength);
  const iso = Number(settings.iso);

  if (exposure) captureEntries.push({ tag: 0x829a, type: 5, count: 1, rational: exposure });
  if (aperture) captureEntries.push({ tag: 0x829d, type: 5, count: 1, rational: aperture });
  if (Number.isInteger(iso) && iso > 0 && iso <= 65535) captureEntries.push({ tag: 0x8827, type: 3, count: 1, value: iso });
  if (focal) captureEntries.push({ tag: 0x920a, type: 5, count: 1, rational: focal });
  captureEntries.push({ tag: 0xa002, type: 4, count: 1, value: width });
  captureEntries.push({ tag: 0xa003, type: 4, count: 1, value: height });
  return { ifd0: entries, exif: captureEntries };
}

function formatExifDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError("Export timestamp must be a valid date.");
  const pad = (number) => String(number).padStart(2, "0");
  return date.getFullYear() + ":" + pad(date.getMonth() + 1) + ":" + pad(date.getDate()) +
    " " + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
}

function writeU16(view, offset, value) {
  view.setUint16(offset, value, true);
}

function writeU32(view, offset, value) {
  view.setUint32(offset, value, true);
}

function buildTiff(sourceMetadata, exportedAt, width, height) {
  const groups = exifEntries(sourceMetadata || {}, exportedAt, width, height);
  const ifd0Offset = 8;
  const ifd0Length = 2 + groups.ifd0.length * 12 + 4;
  const exifOffset = ifd0Offset + ifd0Length;
  const exifLength = 2 + groups.exif.length * 12 + 4;
  let dataOffset = exifOffset + exifLength;

  const prepare = (entries) => entries.map((entry) => {
    if (entry.pointer) return { ...entry, value: exifOffset };
    if (entry.data && entry.data.length > 4) {
      const result = { ...entry, dataOffset };
      dataOffset += entry.data.length;
      return result;
    }
    if (entry.rational) {
      const result = { ...entry, dataOffset };
      dataOffset += 8;
      return result;
    }
    return entry;
  });

  const ifd0 = prepare(groups.ifd0);
  const exif = prepare(groups.exif);
  const bytes = new Uint8Array(dataOffset);
  const view = new DataView(bytes.buffer);
  bytes.set([73, 73], 0);
  writeU16(view, 2, 42);
  writeU32(view, 4, ifd0Offset);

  const writeIfd = (entries, offset) => {
    // TIFF/EXIF requires IFD entries to be sorted by ascending tag number.
    // Some permissive readers tolerate unsorted entries; Android Gallery may
    // discard the entire Exif IFD (including camera settings) when it is not.
    const orderedEntries = [...entries].sort((left, right) => left.tag - right.tag);
    writeU16(view, offset, orderedEntries.length);
    orderedEntries.forEach((entry, index) => {
      const at = offset + 2 + index * 12;
      writeU16(view, at, entry.tag);
      writeU16(view, at + 2, entry.type);
      writeU32(view, at + 4, entry.count);
      if (entry.data) {
        if (entry.data.length <= 4) bytes.set(entry.data, at + 8);
        else {
          writeU32(view, at + 8, entry.dataOffset);
          bytes.set(entry.data, entry.dataOffset);
        }
      } else if (entry.rational) {
        writeU32(view, at + 8, entry.dataOffset);
        writeU32(view, entry.dataOffset, entry.rational.numerator);
        writeU32(view, entry.dataOffset + 4, entry.rational.denominator);
      } else if (entry.type === 3) {
        writeU16(view, at + 8, entry.value);
      } else {
        writeU32(view, at + 8, entry.value);
      }
    });
    writeU32(view, offset + 2 + entries.length * 12, 0);
  };

  writeIfd(ifd0, ifd0Offset);
  writeIfd(exif, exifOffset);
  return bytes;
}

/**
 * Add a truthful EXIF block to a newly rendered JPEG.
 * Camera/capture values come only from the source file's parsed EXIF.
 * Software and DateTime explicitly describe the Full-HD export operation.
 */
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU32BE(view, offset, value) {
  view.setUint32(offset, value, false);
}

/**
 * Add a standard PNG eXIf chunk. Camera fields are copied only from the
 * selected source photo's parsed EXIF; no missing capture fact is invented.
 */
export function injectPngExif(pngBytes, sourceMetadata, exportedAt = new Date(), width = 1080, height = 1920) {
  const input = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (input.length < 20 || !signature.every((byte, index) => input[index] === byte)) {
    throw new TypeError("Full-HD export encoder did not return a PNG file.");
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new TypeError("Export dimensions are invalid.");
  }

  const tiff = buildTiff(sourceMetadata || {}, exportedAt, width, height);
  const type = new Uint8Array([101, 88, 73, 102]); // eXIf
  const crcInput = new Uint8Array(type.length + tiff.length);
  crcInput.set(type, 0);
  crcInput.set(tiff, type.length);
  const chunk = new Uint8Array(12 + tiff.length);
  const chunkView = new DataView(chunk.buffer);
  writeU32BE(chunkView, 0, tiff.length);
  chunk.set(type, 4);
  chunk.set(tiff, 8);
  writeU32BE(chunkView, 8 + tiff.length, crc32(crcInput));

  let offset = 8;
  let insertAt = -1;
  let existingExifStart = -1;
  let existingExifEnd = -1;
  while (offset + 12 <= input.length) {
    const view = new DataView(input.buffer, input.byteOffset + offset, 4);
    const length = view.getUint32(0, false);
    const typeText = String.fromCharCode(
      input[offset + 4], input[offset + 5], input[offset + 6], input[offset + 7]
    );
    const end = offset + 12 + length;
    if (end > input.length) throw new TypeError("PNG chunk length exceeds file bounds.");
    if (typeText === "IHDR") insertAt = end;
    if (typeText === "eXIf") {
      existingExifStart = offset;
      existingExifEnd = end;
    }
    if (typeText === "IEND") break;
    offset = end;
  }
  if (insertAt < 0) throw new TypeError("PNG image has no valid IHDR chunk.");
  let source = input;
  if (existingExifStart >= 0) {
    const withoutExistingExif = new Uint8Array(input.length - (existingExifEnd - existingExifStart));
    withoutExistingExif.set(input.subarray(0, existingExifStart), 0);
    withoutExistingExif.set(input.subarray(existingExifEnd), existingExifStart);
    source = withoutExistingExif;
    insertAt = existingExifStart < insertAt ? insertAt - (existingExifEnd - existingExifStart) : insertAt;
  }
  const output = new Uint8Array(source.length + chunk.length);
  output.set(source.subarray(0, insertAt), 0);
  output.set(chunk, insertAt);
  output.set(source.subarray(insertAt), insertAt + chunk.length);
  return output;
}

export function injectCaptureExif(jpegBytes, sourceMetadata, exportedAt = new Date(), width = 1080, height = 1920) {
  const input = jpegBytes instanceof Uint8Array ? jpegBytes : new Uint8Array(jpegBytes);
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) {
    throw new TypeError("Full-HD export encoder did not return a JPEG file.");
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new TypeError("Export dimensions are invalid.");
  }
  const tiff = buildTiff(sourceMetadata, exportedAt, width, height);
  const payload = new Uint8Array(6 + tiff.length);
  payload.set([69, 120, 105, 102, 0, 0], 0);
  payload.set(tiff, 6);
  const segmentLength = payload.length + 2;
  if (segmentLength > 65535) throw new RangeError("EXIF data is too large for a JPEG APP1 segment.");
  const output = new Uint8Array(input.length + payload.length + 6);
  output.set([0xff, 0xd8, 0xff, 0xe1, (segmentLength >> 8) & 0xff, segmentLength & 0xff], 0);
  output.set(payload, 6);
  output.set(input.subarray(2), 6 + payload.length);
  return output;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Full-HD image encoding returned an empty file."));
          return;
        }
        resolve(blob);
      }, type, quality);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Create a JPEG that is at least Full HD and preserves larger camera-native
 * source dimensions. The complete source is contain-fitted without cropping.
 */
export async function createFullHdPhoto(file, sourceMetadata, options = {}) {
  if (!file || typeof file.arrayBuffer !== "function" || !Number.isFinite(file.size)) {
    throw new TypeError("A valid browser File or Blob is required.");
  }
  const runtime = options.runtime || globalThis;
  if (typeof runtime.createImageBitmap !== "function" || !runtime.document ||
      typeof runtime.document.createElement !== "function" || typeof runtime.File !== "function") {
    throw new Error("इस ब्राउज़र में Full-HD फोटो निर्यात के लिए आवश्यक Image/Canvas सुविधाएँ उपलब्ध नहीं हैं।");
  }

  const exportedAt = options.exportedAt instanceof Date ? options.exportedAt : new Date();
  const bitmap = await runtime.createImageBitmap(file, { imageOrientation: "from-image" });
  let canvas;
  try {
    const layout = getFullHdLayout(bitmap.width, bitmap.height);
    const meetsFullHd = bitmap.width >= 1080 && bitmap.height >= 1920 ||
      bitmap.width >= 1920 && bitmap.height >= 1080;
    if (file.type === "image/jpeg" && meetsFullHd &&
        layout.width === bitmap.width && layout.height === bitmap.height) {
      const originalName = String(file.name || "camera-photo.jpg");
      const stem = originalName.replace(/\\.[^.]+$/, "") || "camera-photo";
      return new runtime.File([file], stem + "-FullHD.jpg", {
        type: "image/jpeg",
        lastModified: Number.isFinite(file.lastModified) ? file.lastModified : Date.now(),
      });
    }
    canvas = runtime.document.createElement("canvas");
    canvas.width = layout.width;
    canvas.height = layout.height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Full-HD Canvas context उपलब्ध नहीं है।");
    context.fillStyle = "#000000";
    context.fillRect(0, 0, layout.width, layout.height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, layout.left, layout.top, layout.drawWidth, layout.drawHeight);

    // This workflow is JPEG-only. Never switch formats based on file size.
    // Keep maximum browser JPEG quality and preserve actual source capture data
    // in the EXIF fields that belong to the selected photo.
    const encoded = await canvasToBlob(canvas, "image/jpeg", 1);
    if (encoded.type !== "image/jpeg") {
      throw new Error("इस ब्राउज़र में JPEG निर्यात उपलब्ध नहीं है। PNG विकल्प नहीं बनाया जाएगा।");
    }
    const encodedBytes = new Uint8Array(await encoded.arrayBuffer());
    const finalBytes = injectCaptureExif(
      encodedBytes, sourceMetadata, exportedAt, layout.width, layout.height
    );

    const pad = (number) => String(number).padStart(2, "0");
    const fileName = "IMG_" + exportedAt.getFullYear() +
      pad(exportedAt.getMonth() + 1) + pad(exportedAt.getDate()) + "_" +
      pad(exportedAt.getHours()) + pad(exportedAt.getMinutes()) +
      pad(exportedAt.getSeconds()) + "-FullHD.jpg";
    return new runtime.File([finalBytes], fileName, {
      type: "image/jpeg",
      lastModified: exportedAt.getTime(),
    });
  } finally {
    if (bitmap && typeof bitmap.close === "function") bitmap.close();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
