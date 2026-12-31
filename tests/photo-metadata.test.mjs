/* PURE-PRODUCTION-LEVEL-5
 * Deterministic regression tests for truthful, read-only photo metadata parsing.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const moduleSource = await readFile(new URL("../assets/js/photo-metadata.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(moduleSource).toString("base64");
const { readPhotoMetadata } = await import(moduleUrl);

function put16(view, offset, value) { view.setUint16(offset, value, true); }
function put32(view, offset, value) { view.setUint32(offset, value, true); }
function rational(view, offset, numerator, denominator) {
  put32(view, offset, numerator);
  put32(view, offset + 4, denominator);
}

function makeJpegWithExif() {
  // TIFF header + IFD0 (Make, Model, ExifIFD pointer) + Exif IFD.
  const tiff = new Uint8Array(224);
  const view = new DataView(tiff.buffer);
  tiff.set([73, 73]); put16(view, 2, 42); put32(view, 4, 8);
  put16(view, 8, 3);
  const ifd0 = 10;
  const entries = [
    [0x010f, 2, 6, 50],
    [0x0110, 2, 6, 56],
    [0x8769, 4, 1, 56]
  ];
  for (let i = 0; i < entries.length; i++) {
    const at = ifd0 + i * 12;
    const [tag, type, count, value] = entries[i];
    put16(view, at, tag); put16(view, at + 2, type); put32(view, at + 4, count);
    put32(view, at + 8, value);
  }
  put32(view, 48, 0);
  tiff.set(new TextEncoder().encode("V2109\0"), 50);
  tiff.set(new TextEncoder().encode("Camera\0"), 56);
  // Exif IFD is at offset 70.
  put32(view, 42, 70);
  put16(view, 70, 5);
  const exifEntries = [
    [0x9003, 2, 20, 160],
    [0x829a, 5, 1, 184],
    [0x829d, 5, 1, 192],
    [0x8827, 3, 1, 100],
    [0x920a, 5, 1, 200]
  ];
  for (let i = 0; i < exifEntries.length; i++) {
    const at = 72 + i * 12;
    const [tag, type, count, value] = exifEntries[i];
    put16(view, at, tag); put16(view, at + 2, type); put32(view, at + 4, count);
    if (type === 3) put16(view, at + 8, value); else put32(view, at + 8, value);
  }
  put32(view, 132, 0);
  tiff.set(new TextEncoder().encode("2026:12:31 09:30:15\0"), 160);
  rational(view, 184, 1, 100);
  rational(view, 192, 18, 10);
  rational(view, 200, 396, 100);

  const payload = new Uint8Array(6 + tiff.length);
  payload.set([69, 120, 105, 102, 0, 0]); payload.set(tiff, 6);
  const segmentLength = payload.length + 2;
  const jpeg = new Uint8Array(2 + 2 + 2 + payload.length + 2 + 7 + 2);
  let offset = 0;
  jpeg.set([255, 216], offset); offset += 2;
  jpeg.set([255, 225, segmentLength >> 8, segmentLength & 255], offset); offset += 4;
  jpeg.set(payload, offset); offset += payload.length;
  jpeg.set([255, 192, 0, 7, 8, 15, 240, 7, 36], offset); offset += 9;
  jpeg.set([255, 217], offset);
  return jpeg;
}

test("reads genuine EXIF camera and capture settings from JPEG", async () => {
  const bytes = makeJpegWithExif();
  const file = new File([bytes], "camera.jpg", { type: "image/jpeg", lastModified: 1234 });
  const metadata = await readPhotoMetadata(file);
  assert.equal(metadata.kind, "image/jpeg");
  assert.equal(metadata.cameraMake, "V2109");
  assert.equal(metadata.cameraModel, "Camera");
  assert.equal(metadata.takenOn, "2026:12:31 09:30:15");
  assert.equal(metadata.cameraSettings.iso, 100);
  assert.equal(metadata.cameraSettings.aperture, "f/1.8");
  assert.equal(metadata.cameraSettings.shutterSpeed, "1/100 s");
  assert.equal(metadata.cameraSettings.focalLength, "3.96 mm");
  assert.deepEqual(metadata.dimensions, { width: 1828, height: 4080 });
});

test("does not invent camera fields when EXIF is absent", async () => {
  const jpeg = new Uint8Array([255, 216, 255, 192, 0, 7, 8, 0, 2, 0, 3, 1, 255, 217]);
  const file = new File([jpeg], "no-exif.jpg", { type: "image/jpeg" });
  const metadata = await readPhotoMetadata(file);
  assert.equal(metadata.cameraMake, null);
  assert.equal(metadata.cameraModel, null);
  assert.equal(metadata.takenOn, null);
  assert.equal(metadata.cameraSettings.iso, null);
  assert.equal(metadata.dimensions.width, 3);
  assert.equal(metadata.dimensions.height, 2);
});

test("exposes complete Taken on and advanced camera settings fields without fabricating values", async () => {
  const file = new File([makeJpegWithExif()], "camera-details.jpg", {
    type: "image/jpeg",
    lastModified: 1234
  });
  const metadata = await readPhotoMetadata(file);
  assert.deepEqual(metadata.takenOnDetails, {
    dateTimeOriginal: "2026:12:31 09:30:15",
    subSecond: null,
    offset: null,
    dateTimeDigitized: null,
    digitizedSubSecond: null,
    digitizedOffset: null,
    fileDateTime: null,
    imageUniqueId: null
  });
  assert.equal(metadata.lens.make, null);
  assert.equal(metadata.lens.model, null);
  assert.equal(metadata.cameraSettings.aperture, "f/1.8");
  assert.equal(metadata.cameraSettings.shutterSpeed, "1/100 s");
  assert.equal(metadata.cameraSettings.focalLength, "3.96 mm");
  assert.equal(metadata.cameraSettings.iso, 100);
  assert.equal(metadata.cameraSettings.flash, null);
  assert.equal(metadata.cameraSettings.whiteBalance, null);
  assert.equal(metadata.cameraSettings.meteringMode, null);
});

test("all camera and Taken on details stay explicitly absent when the source has no EXIF", async () => {
  const jpeg = new Uint8Array([255, 216, 255, 192, 0, 7, 8, 0, 2, 0, 3, 1, 255, 217]);
  const metadata = await readPhotoMetadata(new File([jpeg], "no-exif.jpg", { type: "image/jpeg" }));
  assert.deepEqual(metadata.takenOnDetails, {
    dateTimeOriginal: null, subSecond: null, offset: null,
    dateTimeDigitized: null, digitizedSubSecond: null, digitizedOffset: null,
    fileDateTime: null, imageUniqueId: null
  });
  assert.deepEqual(metadata.lens, { make: null, model: null, specification: null });
  assert.deepEqual(metadata.cameraSettings, { aperture: null, shutterSpeed: null, iso: null, focalLength: null, focalLength35mm: null, exposureProgram: null, meteringMode: null, flash: null, exposureBias: null, brightness: null, maxAperture: null, subjectDistance: null, lightSource: null, whiteBalance: null, digitalZoom: null, sceneCaptureType: null, gainControl: null, contrast: null, saturation: null, sharpness: null, sensingMethod: null, colorSpace: null, focalPlaneXResolution: null, focalPlaneYResolution: null, focalPlaneResolutionUnit: null, exposureMode: null, customRendered: null, subjectDistanceRange: null, sensitivityType: null, recommendedExposureIndex: null, standardOutputSensitivity: null, isoSpeed: null });
});

test("does not modify the source photo bytes", async () => {
  const bytes = makeJpegWithExif();
  const original = bytes.slice();
  const file = new File([bytes], "unchanged.jpg", { type: "image/jpeg" });
  await readPhotoMetadata(file);
  assert.deepEqual(bytes, original);
});

test("rejects values that are not File or Blob objects", async () => {
  await assert.rejects(() => readPhotoMetadata(null), TypeError);
});
