/* PURE-PRODUCTION-LEVEL-5 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const exporterSource = await readFile(new URL("../assets/js/photo-export.js", import.meta.url), "utf8");
const metadataSource = await readFile(new URL("../assets/js/photo-metadata.js", import.meta.url), "utf8");
const exporter = await import("data:text/javascript;base64," + Buffer.from(exporterSource).toString("base64"));
const metadataModule = await import("data:text/javascript;base64," + Buffer.from(metadataSource).toString("base64"));
const { getFullHdLayout, injectCaptureExif, injectPngExif } = exporter;
const { readPhotoMetadata } = metadataModule;

function minimalJpeg(width = 1080, height = 1920) {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xd9
  ]);
}

test("portrait input maps to Full HD portrait without cropping", () => {
  const layout = getFullHdLayout(1836, 4080);
  assert.equal(layout.width, 1836);
  assert.equal(layout.height, 4080);
  assert.equal(layout.drawWidth, 1836);
  assert.equal(layout.drawHeight, 4080);
  assert.equal(layout.left, 0);
  assert.equal(layout.top, 0);
});

test("landscape input maps to Full HD landscape without cropping", () => {
  const layout = getFullHdLayout(4000, 3000);
  assert.equal(layout.width, 4000);
  assert.equal(layout.height, 3000);
  assert.equal(layout.drawWidth, 4000);
  assert.equal(layout.drawHeight, 3000);
  assert.equal(layout.left, 0);
  assert.equal(layout.top, 0);
});

test("invalid source dimensions are rejected", () => {
  assert.throws(() => getFullHdLayout(0, 100), TypeError);
  assert.throws(() => getFullHdLayout(100, Number.NaN), TypeError);
});

test("export EXIF carries only supplied camera identity and capture facts", async () => {
  const exportedAt = new Date("2026-12-31T12:30:00");
  const source = {
    cameraMake: "Apple",
    cameraModel: "iPhone 15",
    takenOn: "2026:12:31 11:25:00",
    cameraSettings: {
      aperture: "f/1.8",
      shutterSpeed: "1/100 s",
      focalLength: "3.96 mm",
      iso: 100
    }
  };
  const output = injectCaptureExif(minimalJpeg(1836, 4080), source, exportedAt, 1836, 4080);
  const file = new File([output], "photo-FullHD.jpg", {
    type: "image/jpeg",
    lastModified: exportedAt.getTime()
  });
  const metadata = await readPhotoMetadata(file);
  assert.equal(metadata.cameraMake, "Apple");
  assert.equal(metadata.cameraModel, "iPhone 15");
  assert.equal(metadata.takenOn, "2026:12:31 11:25:00");
  assert.equal(metadata.cameraSettings.aperture, "f/1.8");
  assert.equal(metadata.cameraSettings.shutterSpeed, "1/100 s");
  assert.equal(metadata.cameraSettings.focalLength, "3.96 mm");
  assert.equal(metadata.cameraSettings.iso, 100);
  assert.deepEqual(metadata.dimensions, { width: 1836, height: 4080 });
});

test("missing source camera data is not invented", async () => {
  const output = injectCaptureExif(minimalJpeg(), {}, new Date("2026-12-31T12:30:00"), 1080, 1920);
  const file = new File([output], "unknown-FullHD.jpg", { type: "image/jpeg" });
  const metadata = await readPhotoMetadata(file);
  assert.equal(metadata.cameraMake, null);
  assert.equal(metadata.cameraModel, null);
  assert.equal(metadata.takenOn, null);
  assert.equal(metadata.cameraSettings.iso, null);
  assert.deepEqual(metadata.dimensions, { width: 1080, height: 1920 });
});


test("EXIF IFD entries are serialized in ascending tag order for Android readers", () => {
  const output = injectCaptureExif(minimalJpeg(), {
    cameraMake: "Vivo",
    cameraModel: "V2109",
    cameraSettings: {
      aperture: "f/1.8",
      shutterSpeed: "1/25 s",
      focalLength: "3.96 mm",
      iso: 1797
    }
  }, new Date("2026-12-31T18:40:00"), 1080, 1920);
  const app1 = output.findIndex((byte, index) =>
    index + 1 < output.length && byte === 0xff && output[index + 1] === 0xe1
  );
  assert.ok(app1 > 0);
  const tiffStart = app1 + 10;
  const view = new DataView(output.buffer, output.byteOffset, output.byteLength);
  const ifd0Offset = view.getUint32(tiffStart + 4, true);
  const readTags = (ifdOffset) => {
    const count = view.getUint16(tiffStart + ifdOffset, true);
    return Array.from({ length: count }, (_, index) =>
      view.getUint16(tiffStart + ifdOffset + 2 + index * 12, true)
    );
  };
  const primaryTags = readTags(ifd0Offset);
  const exifPointerEntry = primaryTags.indexOf(0x8769);
  assert.ok(exifPointerEntry >= 0);
  const exifIfdOffset = view.getUint32(
    tiffStart + ifd0Offset + 2 + exifPointerEntry * 12 + 8, true
  );
  const exifTags = readTags(exifIfdOffset);
  assert.deepEqual(primaryTags, [...primaryTags].sort((a, b) => a - b));
  assert.deepEqual(exifTags, [...exifTags].sort((a, b) => a - b));
  assert.ok(exifTags.includes(0x829a));
  assert.ok(exifTags.includes(0x829d));
  assert.ok(exifTags.includes(0x8827));
  assert.ok(exifTags.includes(0x920a));
});

test("native 1836x4080 camera resolution is retained for the five-photo sample", () => {
  const layout = getFullHdLayout(1836, 4080);
  assert.deepEqual(
    { width: layout.width, height: layout.height },
    { width: 1836, height: 4080 }
  );
});

test("original capture date and time survive export separately from export time", async () => {
  const sourceCapture = "2027:01:01 01:08:22";
  const output = injectCaptureExif(minimalJpeg(1836, 4080), {
    cameraMake: "Vivo",
    cameraModel: "V2109",
    takenOn: sourceCapture,
    cameraSettings: {
      aperture: "f/1.8",
      shutterSpeed: "1/14 s",
      focalLength: "3.96 mm",
      iso: 8350
    }
  }, new Date("2027-01-01T02:30:00"), 1836, 4080);
  const metadata = await readPhotoMetadata(
    new File([output], "IMG_20270101_010822-FullHD.jpg", { type: "image/jpeg" })
  );
  assert.equal(metadata.takenOn, sourceCapture);
  assert.equal(metadata.cameraModel, "V2109");
  assert.equal(metadata.cameraSettings.aperture, "f/1.8");
  assert.equal(metadata.cameraSettings.shutterSpeed, "1/14 s");
  assert.equal(metadata.cameraSettings.focalLength, "3.96 mm");
  assert.equal(metadata.cameraSettings.iso, 8350);
  assert.deepEqual(metadata.dimensions, { width: 1836, height: 4080 });
});

test("two source photos retain their own distinct camera settings", async () => {
  const exportedAt = new Date("2027-01-01T01:08:22");
  const firstSource = {
    cameraMake: "Vivo", cameraModel: "V2109",
    cameraSettings: {
      aperture: "f/1.8", shutterSpeed: "1/14 s",
      focalLength: "3.96 mm", iso: 8350
    }
  };
  const secondSource = {
    cameraMake: "Apple", cameraModel: "iPhone 15",
    cameraSettings: {
      aperture: "f/1.6", shutterSpeed: "1/100 s",
      focalLength: "6.7 mm", iso: 100
    }
  };
  const firstBytes = injectCaptureExif(minimalJpeg(), firstSource, exportedAt, 1080, 1920);
  const secondBytes = injectCaptureExif(minimalJpeg(), secondSource, exportedAt, 1080, 1920);
  const first = await readPhotoMetadata(new File([firstBytes], "first.jpg", { type: "image/jpeg" }));
  const second = await readPhotoMetadata(new File([secondBytes], "second.jpg", { type: "image/jpeg" }));
  assert.equal(first.cameraModel, "V2109");
  assert.equal(first.cameraSettings.iso, 8350);
  assert.equal(first.cameraSettings.shutterSpeed, "1/14 s");
  assert.equal(second.cameraModel, "iPhone 15");
  assert.equal(second.cameraSettings.iso, 100);
  assert.equal(second.cameraSettings.shutterSpeed, "1/100 s");
  assert.notDeepEqual(first.cameraSettings, second.cameraSettings);
});

test("Full HD export implementation is JPEG-only and has no PNG fallback", () => {
  assert.ok(exporterSource.includes('canvasToBlob(canvas, "image/jpeg", 1)'));
  assert.ok(exporterSource.includes("This workflow is JPEG-only"));
  assert.ok(!exporterSource.includes('canvasToBlob(canvas, "image/png"'));
  assert.ok(exporterSource.includes('-FullHD.jpg'));
  assert.ok(exporterSource.includes('type: "image/jpeg"'));
});

test("export does not invent DateTimeOriginal or DateTimeDigitized when source has no capture timestamp", async () => {
  const exportedAt = new Date("2027-01-01T02:30:00");
  const output = injectCaptureExif(minimalJpeg(), {
    cameraMake: "Vivo",
    cameraModel: "V2109",
    cameraSettings: { aperture: "f/1.8", shutterSpeed: "1/14 s", focalLength: "3.96 mm", iso: 8350 }
  }, exportedAt, 1080, 1920);
  const metadata = await readPhotoMetadata(
    new File([output], "no-capture-time.jpg", { type: "image/jpeg" })
  );
  assert.equal(metadata.takenOn, null);
  assert.equal(metadata.takenOnDetails.dateTimeDigitized, null);
  assert.equal(metadata.cameraModel, "V2109");
  assert.equal(metadata.cameraSettings.iso, 8350);
});

test("EXIF injection rejects non-JPEG and invalid dimensions", () => {
  assert.throws(() => injectCaptureExif(new Uint8Array([1, 2, 3]), {}, new Date(), 1080, 1920), TypeError);
  assert.throws(() => injectCaptureExif(minimalJpeg(), {}, new Date(), 0, 1920), TypeError);
});

  assert.throws(() => injectCaptureExif(new Uint8Array([1, 2, 3]), {}, new Date(), 1080, 1920), TypeError);
  assert.throws(() => injectCaptureExif(minimalJpeg(), {}, new Date(), 0, 1920), TypeError);
});
