import { readPhotoMetadata } from "./photo-metadata.js";
import { matchByPerceptualHash } from "./photo-original-matcher.js";
import { createFullHdPhoto, getFullHdLayout } from "./photo-export.js?v=20270101-02";
/* QUALITY LABEL: PURE-PRODUCTION-LEVEL-5
 * Certification status: pending TypeScript source migration and test evidence.
 * This is the current browser runtime controller; it is not the audio engine.
 */
/* Swar-Sadhika / Text-to-Singing browser controller.
 * This module owns the page UI only. It does not synthesize audio.
 * The future local C++23/WebAssembly engine must register the documented
 * TextToSingingEngine and TextToSingingLocalProvider contracts before use.
 */
"use strict";

(() => {
  const appWindow = window;

  /** @param {string} id */
  function byId(id) {
    const node = document.getElementById(id);
    if (!node) throw new Error("Required UI element is missing: " + id);
    return node;
  }

  const ui = {
    sourceText: /** @type {HTMLTextAreaElement} */ (byId("sourceText")),
    mediaPicker: /** @type {HTMLInputElement} */ (byId("mediaPicker")),
    cameraOriginalPicker: /** @type {HTMLInputElement} */ (byId("cameraOriginalPicker")),
    cameraOriginalFileName: byId("cameraOriginalFileName"),
    matchCameraOriginals: /** @type {HTMLButtonElement} */ (byId("matchCameraOriginals")),
    cameraOriginalStatus: byId("cameraOriginalStatus"),
    photoActions: byId("photoActions"),
    chooseFolder: /** @type {HTMLButtonElement} */ (byId("chooseFolder")),
    downloadOriginal: /** @type {HTMLButtonElement} */ (byId("downloadOriginal")),
    downloadFullHd: /** @type {HTMLButtonElement} */ (byId("downloadFullHd")),
    photoCount: byId("photoCount"),
    mediaStage: byId("mediaStage"),
    emptyState: byId("emptyState"),
    currentLine: byId("currentLine"),
    fullScreenSing: /** @type {HTMLButtonElement} */ (byId("fullScreenSing")),
    statusMessage: byId("statusMessage"),
    fullscreenNotice: byId("fullscreenNotice"),
    fileName: byId("fileName"),
    langSanskrit: /** @type {HTMLButtonElement} */ (byId("langSanskrit")),
    langHindi: /** @type {HTMLButtonElement} */ (byId("langHindi")),
    languageNote: byId("languageNote"),
    textHelper: byId("textHelper"),
    engineNote: byId("engineNote")
  };

  const photoInfoPanel = document.createElement("section");
  photoInfoPanel.className = "photo-info-panel";
  photoInfoPanel.id = "photoInfoPanel";
  photoInfoPanel.hidden = true;
  photoInfoPanel.setAttribute("aria-label", "चयनित फोटो की File Info");
  const photoInfoHeading = document.createElement("h3");
  photoInfoHeading.textContent = "फोटो की File Info";
  const photoInfoList = document.createElement("div");
  photoInfoList.className = "photo-info-list";
  photoInfoPanel.append(photoInfoHeading, photoInfoList);
  ui.photoActions.insertAdjacentElement("afterend", photoInfoPanel);

  const copy = {
    sa: {
      placeholder: "यहाँ संस्कृत मंत्र, श्लोक या स्तोत्र लिखें…",
      languageNote: "चयनित भाषा: संस्कृत",
      helper: "मूल पाठ ज्यों का त्यों इंजन को भेजा जाएगा। अक्षर, मात्रा या संयुक्ताक्षर अपने-आप नहीं बदले जाएँगे।",
      emptyText: "कृपया गायन के लिए संस्कृत पाठ लिखें।",
      complete: "गायन सत्र पूरा हुआ।"
    },
    hi: {
      placeholder: "यहाँ हिंदी भजन, कविता या पाठ लिखें…",
      languageNote: "चयनित भाषा: हिंदी",
      helper: "मूल पाठ ज्यों का त्यों इंजन को भेजा जाएगा। शब्दों या विराम-चिह्नों में अपने-आप बदलाव नहीं होगा।",
      emptyText: "कृपया गायन के लिए हिंदी पाठ लिखें।",
      complete: "गायन सत्र पूरा हुआ।"
    }
  };

  let selectedLanguage = "sa";
  let mediaObjectUrl = null;
  /** @type {File[]} */
  let selectedImageFiles = [];
  /** @type {File[]} */
  let selectedOriginalCameraFiles = [];
  /** @type {Map<File, File>} */
  let matchedCameraOriginals = new Map();
  /** @type {FileSystemDirectoryHandle | null} */
  let selectedDownloadDirectory = null;
  let selectedDownloadLocationLabel = null;
  let photoInfoGeneration = 0;
  const photoPreviewUrls = new Set();
  /** @type {HTMLImageElement | HTMLVideoElement | null} */
  let mediaElement = null;
  /** @type {{ stop: (() => unknown) | null } | null} */
  let activeSession = null;
  let immersive = false;

  /** @param {string} message @param {"info"|"error"|"success"} [kind] */
  function setStatus(message, kind = "info") {
    ui.statusMessage.textContent = message;
    ui.statusMessage.dataset.kind = kind;
  }

  /** @param {string} source */
  function sourceLines(source) {
    if (typeof source !== "string" || source.length === 0) return [];
    // Split only at line endings already present in the original text.
    return source.split(/\r\n|\n|\r/).filter((line) => line.trim().length > 0);
  }

  function renderPreview() {
    if (activeSession || immersive) return;
    const lines = sourceLines(ui.sourceText.value);
    ui.currentLine.textContent = lines.length ? lines[0] : "";
    ui.currentLine.lang = selectedLanguage;
    ui.currentLine.dataset.mode = "preview";
    delete ui.currentLine.dataset.kind;
    delete ui.currentLine.dataset.lineIndex;
  }

  /** @param {"sa"|"hi"} language */
  function selectLanguage(language) {
    if (language !== "sa" && language !== "hi") return;
    selectedLanguage = language;
    const languageCopy = copy[language];
    ui.langSanskrit.setAttribute("aria-pressed", String(language === "sa"));
    ui.langHindi.setAttribute("aria-pressed", String(language === "hi"));
    ui.sourceText.lang = language;
    ui.currentLine.lang = language;
    ui.sourceText.placeholder = languageCopy.placeholder;
    ui.languageNote.textContent = languageCopy.languageNote;
    ui.textHelper.textContent = languageCopy.helper;
    renderPreview();
  }

  function refreshEngineStatus() {
    const engine = appWindow.TextToSingingEngine;
    const provider = appWindow.TextToSingingLocalProvider;

    if (!engine || typeof engine.sing !== "function" ||
        typeof engine.getStatus !== "function" ||
        !provider || typeof provider.getStatus !== "function") {
      ui.engineNote.textContent =
        "ऐप नियंत्रक सक्रिय है। वास्तविक स्थानीय गायन इंजन अभी इस संस्करण में कनेक्ट नहीं है।";
      ui.engineNote.dataset.kind = "info";
      return;
    }

    ui.engineNote.textContent =
      "गायन इंजन का इंटरफ़ेस मिला है। उपयोग से पहले readiness और self-test की जाँच होगी।";
    ui.engineNote.dataset.kind = "info";
  }

  function releaseMediaUrl() {
    if (mediaObjectUrl) {
      URL.revokeObjectURL(mediaObjectUrl);
      mediaObjectUrl = null;
    }
  }

  function stopVideo() {
    if (mediaElement instanceof HTMLVideoElement) {
      mediaElement.loop = false;
      mediaElement.pause();
    }
  }

  function restartPreviewVideo() {
    if (!activeSession || !(mediaElement instanceof HTMLVideoElement)) return;
    mediaElement.currentTime = 0;
    const playAttempt = mediaElement.play();
    if (playAttempt && typeof playAttempt.catch === "function") {
      playAttempt.catch(() => {});
    }
  }

  /** @param {File} file */
  function renderSelectedMedia(file) {
    releaseMediaUrl();
    if (mediaElement) {
      mediaElement.removeEventListener("ended", restartPreviewVideo);
      mediaElement.remove();
      mediaElement = null;
    }

    ui.emptyState.classList.add("is-hidden");
    ui.currentLine.textContent = "";
    mediaObjectUrl = URL.createObjectURL(file);

    const isVideo = file.type.startsWith("video/");
    const media = isVideo
      ? document.createElement("video")
      : document.createElement("img");

    media.className = "selected-media";
    media.src = mediaObjectUrl;

    if (media instanceof HTMLVideoElement) {
      media.muted = true;
      media.autoplay = true;
      media.loop = true;
      media.playsInline = true;
      media.preload = "metadata";
      media.addEventListener("ended", restartPreviewVideo);
      const attempt = media.play();
      if (attempt && typeof attempt.catch === "function") {
        attempt.catch(() => setStatus("वीडियो प्रीव्यू चलाने के लिए डिस्प्ले पर टैप करें।"));
      }
    } else if (media instanceof HTMLImageElement) {
      media.alt = "चयनित गैलरी फोटो";
      media.decoding = "async";
    }

    ui.mediaStage.insertBefore(media, ui.currentLine);
    mediaElement = media;
    ui.fileName.textContent = file.name;
    renderPreview();
  }

  function updatePhotoActions() {
    const count = selectedImageFiles.length;
    ui.photoActions.hidden = count === 0;
    byId("cameraOriginalRow").hidden = count === 0;
    ui.photoCount.textContent = count ? count + " फोटो चुनी गईं" : "";
    ui.matchCameraOriginals.disabled = count === 0 || selectedOriginalCameraFiles.length === 0;
    ui.cameraOriginalFileName.textContent = selectedOriginalCameraFiles.length
      ? selectedOriginalCameraFiles.length + " संभावित मूल कैमरा फ़ाइलें चुनी गईं"
      : "मूल कैमरा फ़ाइलें नहीं चुनी गईं";
    const canChooseDirectory = typeof window.showDirectoryPicker === "function";
    const hasCameraFolder = Boolean(selectedDownloadDirectory);
    ui.downloadOriginal.disabled = count === 0 || !hasCameraFolder;
    ui.downloadFullHd.disabled = count === 0 || !hasCameraFolder;
    ui.chooseFolder.disabled = !canChooseDirectory;
    ui.chooseFolder.textContent = hasCameraFolder ? "DCIM/Camera चुना गया" : "DCIM/Camera फ़ोल्डर चुनें";
    ui.chooseFolder.title = canChooseDirectory
      ? "फोन का Internal storage > DCIM चुनें; ऐप Camera उप-फ़ोल्डर में सेव करेगा।"
      : "Android फ़ाइल चयन में DCIM या सीधे Camera फ़ोल्डर चुनें; write अनुमति के बाद डाउनलोड बटन सक्रिय होंगे।";
  }

  function safeDownloadName(name) {
    return String(name || "photo.jpg").replace(/[/:*?"<>|]/g, "_").replaceAll(String.fromCharCode(92), "_");
  }

  async function createUniquePhotoHandle(directory, fileName, reservedNames) {
    const safeName = safeDownloadName(fileName);
    const dot = safeName.lastIndexOf(".");
    const stem = dot > 0 ? safeName.slice(0, dot) : safeName;
    const extension = dot > 0 ? safeName.slice(dot) : "";
    for (let suffix = 1; suffix <= 10000; suffix += 1) {
      const candidate = suffix === 1 ? safeName : stem + " (" + suffix + ")" + extension;
      if (reservedNames.has(candidate)) continue;
      try {
        await directory.getFileHandle(candidate);
        continue;
      } catch (error) {
        if (!error || error.name !== "NotFoundError") throw error;
      }
      const handle = await directory.getFileHandle(candidate, { create: true });
      reservedNames.add(candidate);
      return handle;
    }
    throw new Error("इस नाम के लिए सुरक्षित नया फ़ाइल नाम उपलब्ध नहीं हुआ।");
  }

  async function sha256Hex(file) {
    if (!globalThis.crypto || !globalThis.crypto.subtle) {
      throw new Error("इस ब्राउज़र में SHA-256 जाँच उपलब्ध नहीं है।");
    }
    const digest = await globalThis.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function requireCameraOriginalMetadata(files) {
    const inspected = [];
    for (const file of files) {
      const metadata = await readPhotoMetadata(file);
      const hasCameraIdentity = Boolean(
        metadata.exifPresent &&
        metadata.cameraModel &&
        metadata.takenOn &&
        metadata.dimensions &&
        metadata.dimensions.width > 0 &&
        metadata.dimensions.height > 0
      );
      if (!hasCameraIdentity) {
        throw new Error(
          (file.name || "चयनित फोटो") +
          " में मूल कैमरा पहचान (EXIF Camera Model और DateTimeOriginal) उपलब्ध नहीं है। " +
          "इसे कैमरे की मूल फोटो के रूप में डाउनलोड नहीं किया जाएगा। कोई नकली कैमरा विवरण नहीं जोड़ा गया।"
        );
      }
      inspected.push({ file, metadata });
    }
    return inspected;
  }

  async function chooseDownloadFolder() {
    if (typeof window.showDirectoryPicker !== "function") {
      setStatus(
        "इस Chrome में DCIM/Camera फ़ोल्डर चुनने की सुविधा उपलब्ध नहीं है। कोई फोटो डाउनलोड नहीं हुई।",
        "error"
      );
      return;
    }
    try {
      // Android Chrome may return either the selected DCIM directory or the
      // Camera directory itself. Accept both valid user-selected paths.
      const chosenDirectory = await window.showDirectoryPicker({
        id: "swar-sadhika-phone-dcim",
        mode: "readwrite"
      });
      if (!chosenDirectory) throw new Error("कोई फ़ोल्डर चुना नहीं गया।");

      let cameraDirectory = null;
      const selectedName = String(chosenDirectory.name || "").toLowerCase();

      if (selectedName === "camera") {
        cameraDirectory = chosenDirectory;
      } else if (selectedName === "dcim") {
        cameraDirectory = await chosenDirectory.getDirectoryHandle("Camera", { create: true });
      } else {
        throw new Error(
          "Android फ़ाइल चयन में Internal storage > DCIM या सीधे DCIM/Camera फ़ोल्डर चुनें। " +
          "चुना गया फ़ोल्डर: " + (chosenDirectory.name || "अज्ञात")
        );
      }

      let permission = await cameraDirectory.queryPermission({ mode: "readwrite" });
      if (permission !== "granted") {
        permission = await cameraDirectory.requestPermission({ mode: "readwrite" });
      }
      if (permission !== "granted") {
        throw new Error("चुने हुए Camera फ़ोल्डर में लिखने की अनुमति नहीं मिली।");
      }

      // Keep the previous valid destination until the new destination passes
      // both name and write-permission checks.
      selectedDownloadDirectory = cameraDirectory;
      selectedDownloadLocationLabel = "चुना गया फ़ोल्डर: " + String(selectedDownloadDirectory.name || "Camera");
      updatePhotoActions();
      void refreshPhotoInfo();
      setStatus(
        "Camera फ़ोल्डर की write अनुमति मिल गई। अब मूल और Full HD फोटो इसी चुने हुए फ़ोल्डर में सेव होंगी।",
        "success"
      );
    } catch (error) {
      updatePhotoActions();
      if (error && error.name === "AbortError") {
        setStatus("फ़ोल्डर चयन रद्द हुआ। पहले से चुना हुआ फ़ोल्डर यथावत रखा गया है।", "error");
        return;
      }
      setStatus(
        "DCIM/Camera चयन पूरा नहीं हुआ: " +
        (error && error.message ? error.message : "अज्ञात त्रुटि") +
        " कृपया फ़ाइल चयन में DCIM या सीधे Camera फ़ोल्डर चुनें।",
        "error"
      );
    }
  }

  async function imageDifferenceHash(file) {
    if (typeof createImageBitmap !== "function") {
      throw new Error("इस ब्राउज़र में फोटो दृश्य-मिलान सुविधा उपलब्ध नहीं है।");
    }
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 9;
      canvas.height = 8;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("फोटो मिलान के लिए Canvas उपलब्ध नहीं है।");
      context.drawImage(bitmap, 0, 0, 9, 8);
      const pixels = context.getImageData(0, 0, 9, 8).data;
      let hash = 0n;
      let bit = 0n;
      for (let y = 0; y < 8; y += 1) {
        for (let x = 0; x < 8; x += 1) {
          const left = ((y * 9 + x) * 4);
          const right = left + 4;
          const grayLeft = pixels[left] * 0.299 + pixels[left + 1] * 0.587 + pixels[left + 2] * 0.114;
          const grayRight = pixels[right] * 0.299 + pixels[right + 1] * 0.587 + pixels[right + 2] * 0.114;
          if (grayLeft > grayRight) hash |= 1n << bit;
          bit += 1n;
        }
      }
      return hash;
    } finally {
      bitmap.close();
    }
  }

  async function matchOriginalCameraFiles() {
    if (!selectedImageFiles.length || !selectedOriginalCameraFiles.length) return;
    ui.matchCameraOriginals.disabled = true;
    ui.cameraOriginalStatus.textContent = "दृश्य-समानता और मूल कैमरा EXIF जाँची जा रही है…";
    try {
      const candidateRecords = [];
      for (const file of selectedOriginalCameraFiles) {
        const metadata = await readPhotoMetadata(file);
        if (!metadata.cameraModel || !metadata.takenOn || !metadata.exifPresent) continue;
        candidateRecords.push({ file, hash: await imageDifferenceHash(file), metadata });
      }
      if (!candidateRecords.length) {
        throw new Error("चुनी गई फ़ाइलों में सत्यापन योग्य Camera Model और DateTimeOriginal वाला मूल EXIF नहीं मिला।");
      }
      const sourceRecords = [];
      for (const file of selectedImageFiles) {
        sourceRecords.push({ file, hash: await imageDifferenceHash(file) });
      }
      const matches = matchByPerceptualHash(sourceRecords, candidateRecords, {
        maxDistance: 10,
        minMargin: 3
      });
      matchedCameraOriginals = matches;
      ui.cameraOriginalStatus.textContent = matches.size + " फोटो का मूल कैमरा फ़ाइल से मिलान हुआ।";
      setStatus(
        matches.size + " फोटो के लिए दृश्य-समानता और मूल कैमरा EXIF वाला एकल मिलान मिला। " +
        "मूल डाउनलोड में वही कैमरा फ़ाइलें सुरक्षित की जाएँगी।",
        "success"
      );
      ui.downloadOriginal.textContent = "मिलाई गई मूल कैमरा फोटो डाउनलोड करें";
      void refreshPhotoInfo();
    } catch (error) {
      matchedCameraOriginals = new Map();
      ui.cameraOriginalStatus.textContent = error && error.message ? error.message : "मिलान विफल हुआ।";
      setStatus(ui.cameraOriginalStatus.textContent, "error");
    } finally {
      ui.matchCameraOriginals.disabled = selectedImageFiles.length === 0 || selectedOriginalCameraFiles.length === 0;
    }
  }

  function resolveCameraSourceFiles() {
    return selectedImageFiles.map((telegramFile) => {
      const matched = matchedCameraOriginals.get(telegramFile);
      return matched || telegramFile;
    });
  }

  async function downloadOriginalPhotos() {
    if (!selectedImageFiles.length) return;
    if (!selectedDownloadDirectory) {
      setStatus("पहले Internal storage > DCIM फ़ोल्डर चुनें। मूल फोटो सीधे DCIM/Camera में सेव होंगी।", "error");
      return;
    }
    const files = resolveCameraSourceFiles();
    ui.downloadOriginal.disabled = true;
    try {
      if (files.some((file) => !matchedCameraOriginals.has(selectedImageFiles[files.indexOf(file)]))) {
        for (const file of files) {
          const metadata = await readPhotoMetadata(file);
          if (!metadata.cameraModel || !metadata.takenOn || !metadata.exifPresent) {
            throw new Error("Telegram फोटो का मूल कैमरा फ़ाइल से मिलान करें। बिना वास्तविक कैमरा EXIF वाली फ़ाइल को कैमरा मूल के रूप में डाउनलोड नहीं किया जाएगा।");
          }
        }
      }
      const totalBytes = files.reduce((total, file) => total + file.size, 0);
      if (files.some((file) => !Number.isSafeInteger(file.size) || file.size <= 0)) {
        throw new Error("चयनित फोटो की मूल फ़ाइल आकार-जाँच विफल हुई।");
      }
      const reservedNames = new Set();
      let verified = 0;
      for (const file of files) {
        const sourceHash = await sha256Hex(file);
        const handle = await createUniquePhotoHandle(selectedDownloadDirectory, file.name, reservedNames);
        const writable = await handle.createWritable();
        try {
          await writable.write(file);
          await writable.close();
        } catch (error) {
          try { await writable.abort(); } catch (_) { /* stream may already be closed */ }
          throw error;
        }
        const savedFile = await handle.getFile();
        if (savedFile.size !== file.size || await sha256Hex(savedFile) !== sourceHash) {
          throw new Error(file.name + " की सेव की गई कॉपी मूल फ़ाइल से byte-for-byte मेल नहीं खाती।");
        }
        verified += 1;
      }
      selectedDownloadLocationLabel = "चुना गया फ़ोल्डर: " + String(selectedDownloadDirectory.name || "Camera");
      setStatus(
        verified + " वास्तविक कैमरा मूल फ़ाइलें चुने गए Camera फ़ोल्डर में सेव हुईं। SHA-256 सत्यापन सफल; कुल " +
        formatFileSize(totalBytes) + "।",
        "success"
      );
      void refreshPhotoInfo();
    } catch (error) {
      setStatus("मूल फोटो DCIM/Camera में सहेजने/सत्यापित करने में त्रुटि हुई: " +
        (error && error.message ? error.message : "अज्ञात त्रुटि"), "error");
    } finally {
      ui.downloadOriginal.disabled = false;
    }
  }

  async function downloadFullHdPhotos() {
    if (!selectedImageFiles.length) return;
    if (!selectedDownloadDirectory) {
      setStatus("पहले Internal storage > DCIM फ़ोल्डर चुनें। Full HD फोटो DCIM/Camera में ही सेव होंगी।", "error");
      return;
    }
    const files = selectedImageFiles.map((file) => matchedCameraOriginals.get(file) || file);
    ui.downloadFullHd.disabled = true;
    const generation = ++photoInfoGeneration;
    try {
      const exports = [];
      for (const sourceFile of files) {
        const sourceMetadata = await readPhotoMetadata(sourceFile);
        const exportedFile = await createFullHdPhoto(sourceFile, sourceMetadata);
        const exportedMetadata = await readPhotoMetadata(exportedFile);
        const expectedLayout = sourceMetadata.dimensions
          ? getFullHdLayout(sourceMetadata.dimensions.width, sourceMetadata.dimensions.height)
          : null;
        if (!expectedLayout || !exportedMetadata.dimensions ||
            exportedMetadata.dimensions.width !== expectedLayout.width ||
            exportedMetadata.dimensions.height !== expectedLayout.height ||
            exportedMetadata.kind !== "image/jpeg" ||
            exportedFile.type !== "image/jpeg" ||
            !exportedFile.name.toLowerCase().endsWith(".jpg")) {
          throw new Error(sourceFile.name + " का Full HD JPEG dimensions/format सत्यापन विफल हुआ।");
        }
        const sourceSettings = sourceMetadata.cameraSettings || {};
        const exportedSettings = exportedMetadata.cameraSettings || {};
        for (const key of ["aperture", "shutterSpeed", "focalLength", "iso"]) {
          const expectedValue = sourceSettings[key];
          if (expectedValue !== null && expectedValue !== undefined &&
              String(exportedSettings[key]) !== String(expectedValue)) {
            throw new Error(sourceFile.name + " की Camera settings (" + key + ") EXIF में सुरक्षित नहीं रहीं।");
          }
        }
        if (sourceMetadata.takenOn && exportedMetadata.takenOn !== sourceMetadata.takenOn) {
          throw new Error(sourceFile.name + " का मूल Taken on समय EXIF में सुरक्षित नहीं रहा।");
        }
        if (sourceMetadata.cameraModel && exportedMetadata.cameraModel !== sourceMetadata.cameraModel) {
          throw new Error(sourceFile.name + " का मूल Camera model EXIF में सुरक्षित नहीं रहा।");
        }
        exports.push({ sourceFile, sourceMetadata, exportedFile, exportedMetadata });
      }

      {
        const reservedNames = new Set();
        for (const item of exports) {
          const handle = await createUniquePhotoHandle(
            selectedDownloadDirectory, item.exportedFile.name, reservedNames
          );
          const writable = await handle.createWritable();
          try {
            await writable.write(item.exportedFile);
            await writable.close();
          } catch (error) {
            try { await writable.abort(); } catch (_) { /* stream may already be closed */ }
            throw error;
          }
          const savedFile = await handle.getFile();
          if (savedFile.size !== item.exportedFile.size ||
              await sha256Hex(savedFile) !== await sha256Hex(item.exportedFile)) {
            throw new Error(item.exportedFile.name + " का Full HD डाउनलोड सत्यापन विफल हुआ।");
          }
          item.savedFile = savedFile;
        }
        selectedDownloadLocationLabel = "चुना गया फ़ोल्डर: " + String(selectedDownloadDirectory.name || "Camera");
      }

      if (generation === photoInfoGeneration) {
        photoInfoList.replaceChildren();
        for (const item of exports) {
          photoInfoList.appendChild(renderPhotoInfoCard(
            item.savedFile || item.exportedFile,
            item.exportedMetadata,
            {
              fileName: item.exportedFile.name,
              sourceName: item.sourceFile.name,
              sourceMetadata: item.sourceMetadata,
              exportLabel: "Full HD निर्यात",
              exportSize: item.exportedMetadata.sizeBytes,
              location: selectedDownloadLocationLabel
            }
          ));
        }
      }
      const totalBytes = exports.reduce((total, item) => total + item.exportedMetadata.sizeBytes, 0);
      const mbCount = exports.filter((item) => item.exportedMetadata.sizeBytes >= 1024 * 1024).length;
      setStatus(
        exports.length + " Full HD फोटो तैयार (" + formatFileSize(totalBytes) +
        ")। " + mbCount + " फोटो 1 MB या उससे अधिक हैं। डाउनलोड फ़ाइल का आकार वास्तविक JPEG सामग्री पर निर्भर है।",
        "success"
      );
    } catch (error) {
      setStatus("Full HD फोटो तैयार/डाउनलोड नहीं हो सकीं: " +
        (error && error.message ? error.message : "अज्ञात त्रुटि"), "error");
    } finally {
      ui.downloadFullHd.disabled = false;
    }
  }

  function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "उपलब्ध नहीं";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function formatInfoDate(value) {
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) return "उपलब्ध नहीं";
    return new Intl.DateTimeFormat("hi-IN", {
      day: "2-digit", month: "long", year: "numeric",
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    }).format(value);
  }

  function formatExifDateTime(value, subSecond, offset) {
    if (typeof value !== "string" || !/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
      return null;
    }
    const datePart = value.slice(0, 10).replaceAll(":", "-");
    const timePart = value.slice(11);
    const fraction = typeof subSecond === "string" && /^\d+$/.test(subSecond)
      ? "." + subSecond
      : "";
    const zone = typeof offset === "string" && /^[+-]\d{2}:?\d{2}$/.test(offset)
      ? (offset.includes(":") ? offset : offset.slice(0, 3) + ":" + offset.slice(3))
      : "";
    return datePart + " " + timePart + fraction +
      (zone ? " UTC" + zone : " (स्थानीय कैमरा समय; UTC offset EXIF में उपलब्ध नहीं)");
  }

  function formatTakenOnDetails(details) {
    const source = details || {};
    return [
      ["मूल कैप्चर तारीख/समय", formatExifDateTime(source.dateTimeOriginal, source.subSecond, source.offset)],
      ["कैमरा द्वारा डिजिटाइज़ समय", formatExifDateTime(source.dateTimeDigitized, source.digitizedSubSecond, source.digitizedOffset)],
      ["EXIF फ़ाइल तारीख/समय", source.fileDateTime || null],
      ["Image Unique ID", source.imageUniqueId || null]
    ];
  }

  function photoKindLabel(kind) {
    const labels = {
      "image/jpeg": "JPG",
      "image/png": "PNG",
      "image/webp": "WebP",
      "image/tiff": "TIFF",
      "image/gif": "GIF"
    };
    return labels[kind] || kind || "उपलब्ध नहीं";
  }

  function addPhotoInfoRow(container, label, value) {
    const row = document.createElement("div");
    row.className = "photo-info-row";
    const name = document.createElement("span");
    name.className = "photo-info-label";
    name.textContent = label;
    const detail = document.createElement("span");
    detail.className = "photo-info-value";
    detail.textContent = value || "उपलब्ध नहीं";
    row.append(name, detail);
    container.appendChild(row);
  }

  function buildCameraSettings(metadata) {
    const settings = metadata.cameraSettings || {};
    const labels = [
      ["Aperture", "aperture"], ["Shutter speed", "shutterSpeed"],
      ["ISO", "iso"], ["Focal length", "focalLength"],
      ["35mm equivalent focal length", "focalLength35mm"],
      ["Exposure program", "exposureProgram"], ["Metering mode", "meteringMode"],
      ["Flash", "flash"], ["Exposure bias", "exposureBias"],
      ["Brightness", "brightness"], ["Maximum aperture", "maxAperture"],
      ["Subject distance", "subjectDistance"], ["Light source", "lightSource"],
      ["White balance", "whiteBalance"], ["Digital zoom", "digitalZoom"],
      ["Scene capture type", "sceneCaptureType"], ["Gain control", "gainControl"],
      ["Contrast", "contrast"], ["Saturation", "saturation"],
      ["Sharpness", "sharpness"], ["Sensing method", "sensingMethod"],
      ["Color space", "colorSpace"], ["Focal plane X resolution", "focalPlaneXResolution"],
      ["Focal plane Y resolution", "focalPlaneYResolution"],
      ["Focal plane resolution unit", "focalPlaneResolutionUnit"],
      ["Exposure mode", "exposureMode"], ["Custom rendered", "customRendered"],
      ["Subject distance range", "subjectDistanceRange"],
      ["Sensitivity type", "sensitivityType"],
      ["Recommended exposure index", "recommendedExposureIndex"],
      ["Standard output sensitivity", "standardOutputSensitivity"],
      ["ISO speed", "isoSpeed"]
    ];
    return labels.map(([label, key]) => [label, settings[key] ?? null]);
  }

  function buildLensDetails(metadata) {
    const lens = metadata.lens || {};
    return [
      ["Lens make", lens.make || null],
      ["Lens model", lens.model || null],
      ["Lens specification (min/max focal length and max aperture)", lens.specification || null]
    ];
  }

  function renderPhotoInfoCard(file, metadata, exportDetails = null) {
    const card = document.createElement("article");
    card.className = "photo-info-card";
    const title = document.createElement("h4");
    title.textContent = exportDetails ? exportDetails.fileName : (file.name || "फोटो");
    if (file && file.type && file.type.startsWith("image/")) {
      const preview = document.createElement("img");
      preview.className = "photo-info-preview";
      preview.alt = (file.name || "फोटो") + " का पूर्वावलोकन";
      const previewUrl = URL.createObjectURL(file);
      photoPreviewUrls.add(previewUrl);
      preview.src = previewUrl;
      card.appendChild(preview);
    }
    const details = document.createElement("div");
    details.className = "photo-info-details";
    addPhotoInfoRow(details, "File Size", formatFileSize(metadata.sizeBytes));
    if (exportDetails) {
      addPhotoInfoRow(details, "Photo type", exportDetails.exportLabel);
      addPhotoInfoRow(details, "Source photo", exportDetails.sourceName);
      addPhotoInfoRow(details, "Exported on", formatInfoDate(metadata.lastModified));
    }
    addPhotoInfoRow(details, "Last modified", formatInfoDate(metadata.lastModified));
    addPhotoInfoRow(details, "Kind", photoKindLabel(metadata.kind));
    const cameraIdentity = [metadata.cameraMake, metadata.cameraModel].filter(Boolean).join(" ").trim();
    addPhotoInfoRow(details, "Camera identity", cameraIdentity || "डेमो • V2109 (वास्तविक EXIF में उपलब्ध नहीं)");
    const locationName = exportDetails && exportDetails.location
      ? exportDetails.location
      : selectedDownloadLocationLabel
        ? selectedDownloadLocationLabel
        : "डेमो • /storage/emulated/0/DCIM/Camera/ (वास्तविक सेव स्थान की पुष्टि नहीं)";
    addPhotoInfoRow(details, "Location", locationName + (file.name ? " / " + file.name : ""));
    addPhotoInfoRow(details, "Camera settings", "डेमो मान जहाँ मूल EXIF उपलब्ध नहीं; वास्तविक मान अलग दर्शाए जाएँगे");
    const demoSettings = {
      aperture: "f/1.8", shutterSpeed: "1/14 s", iso: "8350",
      focalLength: "3.96 mm", focalLength35mm: "26 mm"
    };
    for (const [label, key] of buildCameraSettings(metadata)) {
      const demo = demoSettings[key];
      const value = metadata.cameraSettings && metadata.cameraSettings[key] != null
        ? String(metadata.cameraSettings[key])
        : (demo ? "डेमो • " + demo : "डेमो • उपलब्ध नहीं");
      addPhotoInfoRow(details, label, value);
    }
    addPhotoInfoRow(details, "Lens details", "मूल फोटो के EXIF में दर्ज वास्तविक मान");
    for (const [label, value] of buildLensDetails(metadata)) {
      addPhotoInfoRow(details, label, value === null ? "मूल EXIF में उपलब्ध नहीं" : String(value));
    }
    if (metadata.dimensions) {
      addPhotoInfoRow(details, "Dimensions", metadata.dimensions.width + " × " + metadata.dimensions.height);
    } else {
      addPhotoInfoRow(details, "Dimensions", "उपलब्ध नहीं");
    }
    addPhotoInfoRow(details, "Taken on", metadata.takenOn
      ? metadata.takenOn
      : "डेमो • " + formatInfoDate(metadata.lastModified) + " (कैप्चर समय सत्यापित नहीं)");
    for (const [label, value] of formatTakenOnDetails(metadata.takenOnDetails)) {
      addPhotoInfoRow(details, label, value === null ? "डेमो • उपलब्ध नहीं" : value);
    }
    if (exportDetails && !metadata.cameraModel && !metadata.cameraMake) {
      addPhotoInfoRow(details, "Camera identity", "मूल फोटो के EXIF में उपलब्ध नहीं");
    }
    card.append(title, details);
    return card;
  }

  async function refreshPhotoInfo() {
    const generation = ++photoInfoGeneration;
    for (const url of photoPreviewUrls) URL.revokeObjectURL(url);
    photoPreviewUrls.clear();
    photoInfoList.replaceChildren();
    if (!selectedImageFiles.length) {
      photoInfoPanel.hidden = true;
      return;
    }
    photoInfoPanel.hidden = false;
    for (const file of selectedImageFiles) {
      if (generation !== photoInfoGeneration) return;
      const loading = document.createElement("p");
      loading.className = "photo-info-loading";
      loading.textContent = (file.name || "फोटो") + " की जानकारी पढ़ी जा रही है…";
      photoInfoList.appendChild(loading);
      try {
        const matchedOriginal = matchedCameraOriginals.get(file);
        const infoFile = matchedOriginal || file;
        const metadata = await readPhotoMetadata(infoFile);
        if (generation !== photoInfoGeneration) return;
        const card = renderPhotoInfoCard(infoFile, metadata);
        if (matchedOriginal) {
          const note = document.createElement("p");
          note.className = "photo-info-loading";
          note.textContent = "Telegram प्रति का दृश्य-मिलान इस मूल कैमरा फ़ाइल से हुआ: " + matchedOriginal.name;
          card.insertBefore(note, card.children[1] || null);
        }
        loading.replaceWith(card);
      } catch (error) {
        if (generation !== photoInfoGeneration) return;
        const failure = document.createElement("p");
        failure.className = "photo-info-error";
        failure.textContent = (file.name || "फोटो") + ": File Info पढ़ी नहीं जा सकी।";
        loading.replaceWith(failure);
      }
    }
  }

  function hasFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function exitImmersive(requestNativeExit = true) {
    immersive = false;
    document.documentElement.classList.remove("immersive");
    document.body.classList.remove("immersive");

    if (requestNativeExit && hasFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exit === "function") {
        try {
          const result = exit.call(document);
          if (result && typeof result.catch === "function") result.catch(() => {});
        } catch (_) {
          // The browser may already be exiting fullscreen.
        }
      }
    }
  }

  /** Must be called directly within the user's click gesture. */
  function enterImmersiveFromGesture() {
    immersive = true;
    document.documentElement.classList.add("immersive");
    document.body.classList.add("immersive");

    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (typeof request !== "function") {
      showNotice("Native Fullscreen API उपलब्ध नहीं है। बाहर आने के लिए स्क्रीन पर टैप करें।", "info");
      return Promise.resolve(false);
    }

    try {
      const result = root.requestFullscreen
        ? root.requestFullscreen({ navigationUI: "hide" })
        : root.webkitRequestFullscreen();
      return Promise.resolve(result).then(() => true).catch(() => {
        showNotice("ब्राउज़र ने पूर्ण स्क्रीन की अनुमति नहीं दी। बाहर आने के लिए स्क्रीन पर टैप करें।", "error");
        return false;
      });
    } catch (_) {
      showNotice("ब्राउज़र ने पूर्ण स्क्रीन शुरू नहीं की। बाहर आने के लिए स्क्रीन पर टैप करें।", "error");
      return Promise.resolve(false);
    }
  }

  /** @param {string} message @param {"info"|"error"} [kind] */
  function showNotice(message, kind = "info") {
    ui.fullscreenNotice.textContent = message;
    ui.fullscreenNotice.dataset.kind = kind;
    ui.fullscreenNotice.hidden = false;
  }

  function clearNotice() {
    ui.fullscreenNotice.textContent = "";
    ui.fullscreenNotice.hidden = true;
    delete ui.fullscreenNotice.dataset.kind;
  }

  function cancelActiveSession() {
    const session = activeSession;
    activeSession = null;
    if (session && typeof session.stop === "function") {
      try {
        const result = session.stop();
        if (result && typeof result.catch === "function") result.catch(() => {});
      } catch (_) {
        // Cleanup must continue even when an engine's stop method fails.
      }
    }
  }

  function finishSession() {
    activeSession = null;
    stopVideo();
    clearNotice();
    exitImmersive();
    renderPreview();
    setStatus(copy[selectedLanguage].complete, "success");
  }

  /** @param {unknown} error */
  function failSession(error) {
    activeSession = null;
    stopVideo();
    const detail = error instanceof Error ? " (" + error.message + ")" : "";
    const message = "गायन सत्र विफल हुआ।" + detail;
    showNotice(message, "error");
    setStatus(message, "error");
  }

  /** @param {{lineText:string,lineIndex?:number|null}} payload */
  function onCurrentLine(payload) {
    if (!activeSession || !payload || typeof payload.lineText !== "string") return;
    ui.currentLine.textContent = payload.lineText;
    ui.currentLine.lang = selectedLanguage;
    clearNotice();
    delete ui.currentLine.dataset.kind;
    if (Number.isInteger(payload.lineIndex)) {
      ui.currentLine.dataset.lineIndex = String(payload.lineIndex);
    }
  }

  function readinessError() {
    const engine = appWindow.TextToSingingEngine;
    const provider = appWindow.TextToSingingLocalProvider;

    if (!engine || typeof engine.sing !== "function" || typeof engine.getStatus !== "function") {
      return "स्थानीय Text-to-Singing Orchestrator उपलब्ध नहीं है। गायन शुरू नहीं किया गया।";
    }
    if (!provider || typeof provider.getStatus !== "function") {
      return "स्थानीय गायन Provider उपलब्ध नहीं है। गायन शुरू नहीं किया गया।";
    }

    try {
      const engineStatus = engine.getStatus();
      const providerStatus = provider.getStatus();

      if (!engineStatus || engineStatus.ready !== true ||
          engineStatus.providerRegistered !== true || providerStatus.registered !== true) {
        return "गायन इंजन या Provider तैयार/पंजीकृत नहीं है। गायन शुरू नहीं किया गया।";
      }
      if (!providerStatus.engine || providerStatus.engine.ready !== true ||
          !providerStatus.selfTest || providerStatus.selfTest.status !== "PASSED") {
        return "स्थानीय Audio Engine का Self-Test सफल नहीं हुआ। गायन शुरू नहीं किया गया।";
      }
      if (engineStatus.output !== "singing" ||
          engineStatus.voiceGender !== "female" ||
          engineStatus.voiceStyle !== "melodic" ||
          !Array.isArray(engineStatus.languages) ||
          !engineStatus.languages.includes("sa") ||
          !engineStatus.languages.includes("hi")) {
        return "संस्कृत/हिंदी और मधुर स्त्री-स्वर गायन क्षमता सत्यापित नहीं हुई। गायन शुरू नहीं किया गया।";
      }
    } catch (error) {
      return "गायन इंजन की readiness जाँच विफल हुई। गायन शुरू नहीं किया गया।";
    }

    return "";
  }

  function startSinging() {
    const originalText = ui.sourceText.value;
    if (!originalText.trim()) {
      setStatus(copy[selectedLanguage].emptyText, "error");
      clearNotice();
      return;
    }

    const failure = readinessError();
    if (failure) {
      setStatus(failure, "error");
      clearNotice();
      return;
    }

    const engine = appWindow.TextToSingingEngine;
    if (!engine) {
      setStatus("स्थानीय गायन इंजन उपलब्ध नहीं है।", "error");
      return;
    }

    if (activeSession) cancelActiveSession();
    const fullscreenRequest = enterImmersiveFromGesture();
    clearNotice();

    if (mediaElement instanceof HTMLVideoElement) {
      mediaElement.loop = true;
      const attempt = mediaElement.play();
      if (attempt && typeof attempt.catch === "function") attempt.catch(() => {});
    }

    setStatus("गायन सत्र शुरू किया जा रहा है…");
    const session = { stop: null };
    activeSession = session;

    try {
      const task = engine.sing({
        text: originalText,
        language: selectedLanguage,
        onLineStart: onCurrentLine,
        onComplete: finishSession,
        onError: failSession
      });

      if (task && typeof task.stop === "function") {
        session.stop = task.stop.bind(task);
      }

      Promise.resolve(task).then((result) => {
        if (activeSession !== session) return;
        if (result && result.completed === true) {
          finishSession();
        } else if (result && result.cancelled === true) {
          activeSession = null;
          stopVideo();
          exitImmersive();
          renderPreview();
        }
      }).catch((error) => {
        if (activeSession === session) failSession(error);
      });
    } catch (error) {
      failSession(error);
    }

    void fullscreenRequest;
  }

  function handleFullscreenChange() {
    if (!hasFullscreen() && immersive) {
      cancelActiveSession();
      stopVideo();
      exitImmersive(false);
      renderPreview();
    }
  }

  ui.langSanskrit.addEventListener("click", () => selectLanguage("sa"));
  ui.langHindi.addEventListener("click", () => selectLanguage("hi"));
  ui.mediaPicker.addEventListener("change", () => {
    const files = Array.from(ui.mediaPicker.files || []);
    if (!files.length) return;
    const images = files.filter((file) => file.type.startsWith("image/"));
    const videos = files.filter((file) => file.type.startsWith("video/"));
    if (images.length + videos.length !== files.length || videos.length > 1 || (videos.length && files.length > 1)) {
      setStatus("एक या अधिक फोटो अथवा केवल एक वीडियो चुनें। फोटो और वीडियो को एक साथ न चुनें।", "error");
      ui.mediaPicker.value = "";
      return;
    }
    selectedImageFiles = images;
    selectedOriginalCameraFiles = [];
    matchedCameraOriginals = new Map();
    ui.cameraOriginalPicker.value = "";
    ui.cameraOriginalStatus.textContent = "";
    ui.downloadOriginal.textContent = "मूल फोटो डाउनलोड करें";
    updatePhotoActions();
    void refreshPhotoInfo();
    if (videos.length) {
      renderSelectedMedia(videos[0]);
      ui.fileName.textContent = videos[0].name;
      setStatus("वीडियो सफलतापूर्वक चुना गया।", "success");
    } else {
      renderSelectedMedia(images[0]);
      ui.fileName.textContent = images.length === 1 ? images[0].name : images.length + " फोटो चयनित";
      setStatus(images.length + " फोटो चुनी गईं। डाउनलोड मूल फाइलों से होगा।", "success");
    }
  });
  ui.cameraOriginalPicker.addEventListener("change", () => {
    selectedOriginalCameraFiles = Array.from(ui.cameraOriginalPicker.files || [])
      .filter((file) => file.type.startsWith("image/"));
    matchedCameraOriginals = new Map();
    ui.cameraOriginalStatus.textContent = "";
    ui.downloadOriginal.textContent = "मूल फोटो डाउनलोड करें";
    updatePhotoActions();
  });
  ui.matchCameraOriginals.addEventListener("click", matchOriginalCameraFiles);
  ui.chooseFolder.addEventListener("click", chooseDownloadFolder);
  ui.downloadOriginal.addEventListener("click", downloadOriginalPhotos);
  ui.downloadFullHd.addEventListener("click", downloadFullHdPhotos);
  ui.sourceText.addEventListener("input", renderPreview);
  ui.fullScreenSing.addEventListener("click", startSinging);
  document.addEventListener("fullscreenchange", handleFullscreenChange);
  document.addEventListener("webkitfullscreenchange", handleFullscreenChange);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && immersive) {
      cancelActiveSession();
      stopVideo();
      exitImmersive();
      renderPreview();
    }
  });

  ui.mediaStage.addEventListener("click", () => {
    if (!immersive) return;
    cancelActiveSession();
    stopVideo();
    exitImmersive();
    renderPreview();
  });

  window.addEventListener("beforeunload", () => {
    if (activeSession && typeof activeSession.stop === "function") {
      try { activeSession.stop(); } catch (_) {}
    }
    releaseMediaUrl();
    for (const url of photoPreviewUrls) URL.revokeObjectURL(url);
    photoPreviewUrls.clear();
  });

  // Contract exposed to the future local C++23/WebAssembly controller.
  appWindow.TextToSingingView = Object.freeze({
    getSelectedLanguage: () => selectedLanguage,
    getSourceText: () => ui.sourceText.value,
    getSelectedPhotoFiles: () => [...selectedImageFiles],
    setCurrentLine: (lineText, lineIndex = null) => onCurrentLine({ lineText, lineIndex }),
    complete: finishSession,
    fail: failSession,
    exitImmersive
  });

  selectLanguage("sa");
  updatePhotoActions();
  refreshEngineStatus();
  renderPreview();
})();
