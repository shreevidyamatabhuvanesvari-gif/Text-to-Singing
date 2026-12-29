/* Swar-Sadhika Local TTS + PCM Audio Bridge.
 * Offline rule-based formant speech reference. No trained acoustic model or recordings.
 * The PCM is analyzed for phonetic timing and a reference pitch contour, then re-synthesized
 * by the singing engine; raw speech PCM is never injected blindly into the vocal-tract waveguide.
 * This is synthetic reference speech, not a natural human voice.
 */
export const LOCAL_TTS_PCM_ENGINE_VERSION = "0.1.0";
export const LOCAL_TTS_PCM_ENGINE_ID = "SWR-LOCAL-TTS-PCM-ENGINE-01";
export const PCM_AUDIO_BRIDGE_VERSION = "0.1.0";

const FORMANTS = Object.freeze({
  a: [780, 1180, 2650], aa: [720, 1120, 2600],
  i: [300, 2250, 3000], ii: [280, 2350, 3150],
  u: [350, 850, 2300], uu: [320, 780, 2200],
  vocalicR: [420, 1450, 2450], vocalicRR: [400, 1500, 2500],
  e: [440, 1850, 2700], ai: [520, 1950, 2850],
  o: [500, 950, 2550], au: [600, 1050, 2600]
});
const FORMANT_BW = [120, 190, 320];
const MAX_TEXT_LENGTH = 12000;
const MAX_DURATION_SECONDS = 120;

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
function finite(value, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
function hashSeed(value) {
  let h = 2166136261;
  for (const c of String(value)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function makeNoise(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return (value / 2147483648) - 1;
  };
}
function sampleFormantAmplitude(hz, formants) {
  let sum = 0;
  for (let i = 0; i < formants.length; i += 1) {
    const ratio = (hz - formants[i]) / FORMANT_BW[i];
    sum += Math.exp(-0.5 * ratio * ratio) * (i === 0 ? 1 : i === 1 ? 0.78 : 0.46);
  }
  return sum;
}
function makeVowelSpectrum(vowel, f0) {
  const centers = FORMANTS[vowel];
  if (!centers) throw new RangeError("TTS में स्वर-प्रोफ़ाइल उपलब्ध नहीं: " + vowel);
  const maxHarmonic = Math.min(32, Math.floor(9000 / f0));
  const weights = new Float32Array(maxHarmonic);
  let energy = 0;
  for (let harmonic = 1; harmonic <= maxHarmonic; harmonic += 1) {
    const amplitude = sampleFormantAmplitude(f0 * harmonic, centers) / Math.pow(harmonic, 0.78);
    weights[harmonic - 1] = amplitude;
    energy += amplitude;
  }
  if (energy > 0) for (let i = 0; i < weights.length; i += 1) weights[i] /= energy;
  return weights;
}
function appendNoise(output, startFrame, frameCount, sampleRate, amount, seed, highPass = false) {
  const random = makeNoise(seed);
  let previous = 0;
  for (let i = 0; i < frameCount; i += 1) {
    const raw = random();
    const shaped = highPass ? raw - previous * 0.82 : raw * 0.48 + previous * 0.52;
    previous = raw;
    const attack = Math.min(1, i / Math.max(1, sampleRate * 0.004));
    const release = Math.min(1, (frameCount - i) / Math.max(1, sampleRate * 0.008));
    output[startFrame + i] += shaped * amount * attack * release;
  }
}
function appendVoicedVowel(output, startFrame, frameCount, sampleRate, vowel, f0, seed, phaseState) {
  const spectrum = makeVowelSpectrum(vowel, f0);
  const random = makeNoise(seed);
  const attackFrames = Math.max(1, Math.floor(sampleRate * 0.012));
  const releaseFrames = Math.max(1, Math.floor(sampleRate * 0.018));
  let phase = phaseState.phase;
  for (let i = 0; i < frameCount; i += 1) {
    const localTime = i / sampleRate;
    const pitch = f0 * (1 + 0.012 * Math.sin(2 * Math.PI * 4.7 * localTime));
    const amp = Math.min(1, i / attackFrames, (frameCount - i) / releaseFrames);
    let sample = 0;
    for (let h = 1; h <= spectrum.length; h += 1) {
      sample += spectrum[h - 1] * Math.sin(phase * h);
    }
    sample += random() * 0.004;
    output[startFrame + i] += sample * amp * 0.34;
    phase += (2 * Math.PI * pitch) / sampleRate;
    if (phase >= 2 * Math.PI) phase -= 2 * Math.PI * Math.floor(phase / (2 * Math.PI));
  }
  phaseState.phase = phase;
}
function eventDuration(event) {
  if (event.type === "pause") {
    if (event.reason === "double-danda") return 0.58;
    if (event.reason === "danda" || event.reason === "sentence") return 0.38;
    if (event.reason === "line") return 0.26;
    return 0.105;
  }
  if (event.consonantOnly || event.vowel == null) return 0.075;
  return event.vowelLength === "long" ? 0.235 : 0.145;
}
function getOnsetNoise(event) {
  const onset = String(event.onset || "");
  if (!onset) return 0;
  if (/[शषस]/u.test(onset)) return 0.085;
  if (/[चछजझ]/u.test(onset)) return 0.065;
  if (/[खघथधफभ]/u.test(onset)) return 0.052;
  if (/[कगटडतदपब]/u.test(onset)) return 0.032;
  if (/[ममनणञङ]/u.test(onset)) return 0.018;
  return 0.024;
}
function synthesizeEvents(events, source, options = {}) {
  const sampleRate = Math.round(clamp(finite(options.sampleRate, 24000), 16000, 48000));
  const baseF0 = clamp(finite(options.baseF0Hz, 208), 150, 285);
  const durations = events.map(eventDuration);
  const totalDuration = durations.reduce((a,b)=>a+b,0);
  if (!(totalDuration > 0) || totalDuration > MAX_DURATION_SECONDS) {
    throw new RangeError("स्थानीय TTS की अवधि अनुमत सीमा से बाहर है।");
  }
  const frameCounts = durations.map(duration => Math.max(1, Math.round(duration * sampleRate)));
  const totalFrames = frameCounts.reduce((sum, frames) => sum + frames, 0);
  const samples = new Float32Array(totalFrames);
  const timeline = [];
  const phaseState = {phase:0};
  let cursor = 0;
  events.forEach((event, index) => {
    const durationSeconds = durations[index];
    const startFrame = cursor;
    const frameCount = frameCounts[index];
    const endFrame = startFrame + frameCount;
    const actualCount = endFrame - startFrame;
    if (event.type === "akshara") {
      const onsetDuration = event.onset ? Math.min(0.065, 0.018 * Array.from(event.onset).length) : 0;
      const onsetFrames = Math.min(actualCount, Math.round(onsetDuration * sampleRate));
      if (onsetFrames) appendNoise(samples, startFrame, onsetFrames, sampleRate, getOnsetNoise(event), hashSeed(source + ":" + index), /[शषसचछजझ]/u.test(event.onset));
      if (event.vowel && FORMANTS[event.vowel] && actualCount > onsetFrames) {
        appendVoicedVowel(samples, startFrame + onsetFrames, actualCount - onsetFrames, sampleRate,
          event.vowel, baseF0, hashSeed(event.source + ":" + index), phaseState);
      } else if (actualCount > onsetFrames) {
        appendNoise(samples, startFrame + onsetFrames, actualCount - onsetFrames, sampleRate,
          0.028, hashSeed(source + ":unvoiced:" + index), true);
      }
    }
    let peak = 0;
    for (let i = startFrame; i < endFrame; i += 1) {
      samples[i] = clamp(samples[i], -0.92, 0.92);
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    timeline.push(Object.freeze({
      type: event.type,
      source: event.source,
      sourceStart: event.sourceStart,
      sourceEnd: event.sourceEnd,
      vowel: event.vowel || null,
      startSeconds: startFrame / sampleRate,
      endSeconds: endFrame / sampleRate,
      durationSeconds: actualCount / sampleRate,
      voiced: event.type === "akshara" && Boolean(event.vowel)
    }));
    cursor = endFrame;
  });
  let rmsSum = 0;
  let absolutePeak = 0;
  for (const sample of samples) {
    rmsSum += sample * sample;
    absolutePeak = Math.max(absolutePeak, Math.abs(sample));
  }
  const rms = Math.sqrt(rmsSum / Math.max(1, samples.length));
  if (!(rms > 0.001)) throw new Error("स्थानीय TTS से उपयोगी PCM सिग्नल नहीं बना।");
  return Object.freeze({
    schemaVersion: 1,
    engineId: LOCAL_TTS_PCM_ENGINE_ID,
    kind: "local-formant-reference-speech",
    language: options.language,
    sourceText: source,
    sourceTextPreserved: true,
    sampleRate,
    channelCount: 1,
    samples,
    frameCount: samples.length,
    durationSeconds: samples.length / sampleRate,
    rms,
    peak: absolutePeak,
    phoneticTimeline: Object.freeze(timeline),
    voiceModel: "rule-based-formant-synthesis",
    pretrainedModel: false,
    humanRecording: false,
    externalNetworkRequests: 0
  });
}
function validateAnalysis(analysis, source, language) {
  const sourceChars = Array.from(source);
  const validEvents = analysis && Array.isArray(analysis.events) && analysis.events.length > 0 &&
    analysis.events.every(event => {
      if (!event || (event.type !== "akshara" && event.type !== "pause")) return false;
      if (!Number.isInteger(event.sourceStart) || !Number.isInteger(event.sourceEnd) ||
          event.sourceStart < 0 || event.sourceEnd <= event.sourceStart ||
          event.sourceEnd > sourceChars.length) return false;
      return sourceChars.slice(event.sourceStart, event.sourceEnd).join("") === event.source;
    });
  const vedicProfileMissing = Boolean(analysis && Array.isArray(analysis.diagnostics) &&
    analysis.diagnostics.some(item => item && item.code === "VEDIC_PROFILE_REQUIRED"));
  if (!analysis || analysis.language !== language || analysis.source !== source ||
      analysis.supported !== true || !validEvents || vedicProfileMissing) {
    const error = new Error(language === "sa"
      ? "संस्कृत TTS के लिए पूर्ण समर्थित उच्चारण विश्लेषण उपलब्ध नहीं है।"
      : "हिन्दी TTS के लिए समर्थित उच्चारण विश्लेषण उपलब्ध नहीं है।");
    error.code = language === "sa" ? "SANSKRIT_TTS_ANALYSIS_FAILED" : "HINDI_TTS_ANALYSIS_FAILED";
    throw error;
  }
  return analysis;
}
export function createLocalTtsEngine(options = {}) {
  const analyzers = options.analyzers || {};
  let disposed = false;
  let utteranceCount = 0;
  function synthesize(text, request = {}) {
    if (disposed) throw new Error("Local TTS Engine बंद है।");
    if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT_LENGTH) {
      throw new TypeError("TTS के लिए 1 से " + MAX_TEXT_LENGTH + " अक्षरों तक का मूल पाठ आवश्यक है।");
    }
    const language = request.language;
    const analyze = language === "sa" ? analyzers.analyzeSanskritText :
      language === "hi" ? analyzers.analyzeHindiText : null;
    if (typeof analyze !== "function") throw new Error("केवल Inject किए गए संस्कृत/हिन्दी pronunciation analyzer समर्थित हैं।");
    const analysis = validateAnalysis(request.analysis || analyze(text), text, language);
    const utterance = synthesizeEvents(analysis.events, text, { ...request, language });
    utteranceCount += 1;
    return utterance;
  }
  function getStatus() {
    return Object.freeze({
      version: LOCAL_TTS_PCM_ENGINE_VERSION,
      engineId: LOCAL_TTS_PCM_ENGINE_ID,
      available: !disposed && typeof analyzers.analyzeSanskritText === "function" &&
        typeof analyzers.analyzeHindiText === "function",
      languages: Object.freeze(["sa","hi"]),
      synthesis: "local-rule-based-formant-reference",
      returnsPCM: true,
      sampleType: "Float32Array",
      pretrainedModel: false,
      humanRecording: false,
      networkRequests: 0,
      utteranceCount,
      disposed
    });
  }
  function dispose() { disposed = true; }
  return Object.freeze({ synthesize, getStatus, dispose });
}
export function createPCMAudioBridge() {
  let disposed = false;
  let conversionCount = 0;
  const validatedBuffers = new WeakSet();
  function validate(utterance) {
    if (disposed) throw new Error("PCM Audio Bridge बंद है।");
    if (utterance && typeof utterance === "object" && validatedBuffers.has(utterance)) return utterance;
    const samples = utterance && utterance.samples;
    if (!utterance || utterance.schemaVersion !== 1 ||
        !(samples instanceof Float32Array) ||
        !Number.isInteger(utterance.sampleRate) ||
        utterance.sampleRate < 8000 || utterance.sampleRate > 192000 ||
        utterance.channelCount !== 1 ||
        !Number.isInteger(utterance.frameCount) || utterance.frameCount !== samples.length ||
        typeof utterance.sourceText !== "string" || utterance.sourceTextPreserved !== true ||
        !Array.isArray(utterance.phoneticTimeline) ||
        samples.length < utterance.sampleRate * 0.05 ||
        samples.length > utterance.sampleRate * MAX_DURATION_SECONDS) {
      const error = new TypeError("PCM bridge को वैध mono Float32Array, frame count, source mapping और 8–192 kHz sample rate चाहिए।");
      error.code = "INVALID_PCM_UTTERANCE";
      throw error;
    }
    const ownedSamples = new Float32Array(samples);
    for (let i = 0; i < ownedSamples.length; i += 1) {
      if (!Number.isFinite(ownedSamples[i]) || Math.abs(ownedSamples[i]) > 1.001) {
        throw new RangeError("PCM sample non-finite या अनुमत amplitude range से बाहर है।");
      }
    }
    const bridged = Object.freeze({
      schemaVersion: 1,
      sampleRate: utterance.sampleRate,
      channelCount: 1,
      samples: ownedSamples,
      frameCount: ownedSamples.length,
      durationSeconds: ownedSamples.length / utterance.sampleRate,
      phoneticTimeline: utterance.phoneticTimeline,
      sourceText: utterance.sourceText,
      language: utterance.language,
      referenceKind: utterance.kind
    });
    validatedBuffers.add(bridged);
    conversionCount += 1;
    return bridged;
  }
  function toAudioBuffer(context, pcm) {
    if (disposed) throw new Error("PCM Audio Bridge बंद है।");
    if (!context || typeof context.createBuffer !== "function") throw new TypeError("AudioBuffer बनाने के लिए AudioContext आवश्यक है।");
    const valid = validate(pcm);
    const buffer = context.createBuffer(1, valid.frameCount, valid.sampleRate);
    if (typeof buffer.copyToChannel === "function") {
      buffer.copyToChannel(valid.samples, 0, 0);
    } else {
      buffer.getChannelData(0).set(valid.samples);
    }
    return buffer;
  }
  function analyzeReference(pcm) {
    const valid = validate(pcm);
    const samples = valid.samples;
    const sampleRate = valid.sampleRate;
    const decimation = Math.max(1, Math.ceil(sampleRate / 12000));
    const analysisRate = sampleRate / decimation;
    const reducedLength = Math.floor(samples.length / decimation);
    const reduced = new Float32Array(reducedLength);
    for (let i = 0; i < reducedLength; i += 1) {
      let sum = 0;
      const offset = i * decimation;
      for (let j = 0; j < decimation; j += 1) sum += samples[offset + j];
      reduced[i] = sum / decimation;
    }
    const frameSize = 1024;
    const hop = 512;
    if (reduced.length < frameSize) {
      const error = new RangeError("PCM reference में pitch analysis के लिए पर्याप्त voiced audio नहीं है।");
      error.code = "PCM_REFERENCE_TOO_SHORT";
      throw error;
    }
    const pitches = [];
    let energy = 0;
    for (const sample of samples) energy += sample * sample;
    const rms = Math.sqrt(energy / Math.max(1, samples.length));
    let analyzedFrames = 0;
    const minimumLag = Math.max(2, Math.floor(analysisRate / 285));
    const maximumLag = Math.min(Math.floor(analysisRate / 150), frameSize - 2);
    function correlation(frame, lag, mean) {
      let cross = 0;
      let leftEnergy = 0;
      let rightEnergy = 0;
      for (let j = 0; j < frameSize - lag; j += 2) {
        const a = frame[j] - mean;
        const b = frame[j + lag] - mean;
        cross += a * b;
        leftEnergy += a * a;
        rightEnergy += b * b;
      }
      return cross / Math.sqrt(Math.max(1e-12, leftEnergy * rightEnergy));
    }
    for (let offset = 0; offset + frameSize <= reduced.length; offset += hop) {
      analyzedFrames += 1;
      const frame = reduced.subarray(offset, offset + frameSize);
      let mean = 0;
      for (let j = 0; j < frameSize; j += 1) mean += frame[j];
      mean /= frameSize;
      let square = 0;
      for (let j = 0; j < frameSize; j += 1) {
        const value = frame[j] - mean;
        square += value * value;
      }
      if (Math.sqrt(square / frameSize) < 0.006) continue;
      let bestLag = 0;
      let bestScore = -Infinity;
      for (let lag = minimumLag; lag <= maximumLag; lag += 1) {
        const score = correlation(frame, lag, mean);
        if (score > bestScore) {
          bestScore = score;
          bestLag = lag;
        }
      }
      if (bestLag > 0 && bestScore >= 0.28) {
        let refinedLag = bestLag;
        if (bestLag > minimumLag && bestLag < maximumLag) {
          const before = correlation(frame, bestLag - 1, mean);
          const center = bestScore;
          const after = correlation(frame, bestLag + 1, mean);
          const denominator = before - 2 * center + after;
          if (Math.abs(denominator) > 1e-8) {
            refinedLag += clamp(0.5 * (before - after) / denominator, -0.5, 0.5);
          }
        }
        const pitch = analysisRate / refinedLag;
        if (pitch >= 145 && pitch <= 295) pitches.push(pitch);
      }
    }
    if (!pitches.length) {
      const error = new Error("PCM reference में विश्वसनीय voiced pitch frame नहीं मिला; अनुमानित pitch नहीं बनाया गया।");
      error.code = "PCM_REFERENCE_UNVOICED";
      throw error;
    }
    pitches.sort((a, b) => a - b);
    const middle = Math.floor(pitches.length / 2);
    const medianF0Hz = pitches.length % 2
      ? pitches[middle]
      : (pitches[middle - 1] + pitches[middle]) / 2;
    return Object.freeze({
      kind: "local-tts-pcm-analysis",
      sampleRate,
      analysisSampleRate: analysisRate,
      medianF0Hz: clamp(medianF0Hz, 145, 295),
      voicedFrameRatio: clamp(pitches.length / Math.max(1, analyzedFrames), 0, 1),
      rms,
      sampleCount: samples.length,
      frameCount: analyzedFrames,
      measuredPitchFrames: pitches.length,
      sourceText: valid.sourceText,
      networkRequests: 0
    });
  }
  function getStatus(){return Object.freeze({version:PCM_AUDIO_BRIDGE_VERSION,available:!disposed,conversionCount,validatesFloat32PCM:true,analyzesReference:true,disposed});}
  function dispose(){disposed=true;}
  return Object.freeze({validate,toAudioBuffer,analyzeReference,getStatus,dispose});
}
export function selfTest(testOptions = {}) {
  const events=[
    {type:"akshara",onset:"न",vowel:"a",vowelLength:"short",source:"न",sourceStart:0,sourceEnd:1},
    {type:"pause",reason:"word",source:" ",sourceStart:1,sourceEnd:2},
    {type:"akshara",onset:"म",vowel:"aa",vowelLength:"long",source:"मा",sourceStart:2,sourceEnd:4}
  ];
  const sample=synthesizeEvents(events,"न मा",{language:"hi"});
  const bridge=createPCMAudioBridge();
  const pcm=bridge.validate(sample);
  const reference=bridge.analyzeReference(pcm);
  const sourceMutation=new Float32Array(sample.samples);
  sourceMutation.fill(0.99);
  const isolated=bridge.analyzeReference(pcm);
  const analyzerChecks=[];
  if (testOptions.analyzers) {
    const local=createLocalTtsEngine({analyzers:testOptions.analyzers});
    for (const [language,text] of [["sa","ॐ नमः शिवाय।"],["hi","नमस्कार।"]]) {
      try {
        const utterance=local.synthesize(text,{language});
        const checked=bridge.validate(utterance);
        const measured=bridge.analyzeReference(checked);
        analyzerChecks.push([language,checked.sourceText===text&&
          checked.phoneticTimeline.map(item=>item.source).join("")===text&&
          measured.measuredPitchFrames>0]);
      } catch (_) {
        analyzerChecks.push([language,false]);
      }
    }
    try {
      local.synthesize("अ॑",{language:"sa"});
      analyzerChecks.push(["unsupported-vedic-profile",false]);
    } catch (error) {
      analyzerChecks.push(["unsupported-vedic-profile",error.code==="SANSKRIT_TTS_ANALYSIS_FAILED"]);
    }
    local.dispose();
  }
  const checks=[
    ["PCM Float32Array",sample.samples instanceof Float32Array],
    ["valid sample rate",sample.sampleRate>=16000&&sample.sampleRate<=48000],
    ["finite bounded PCM",Array.from(sample.samples).every(v=>Number.isFinite(v)&&Math.abs(v)<=1)],
    ["exact source text retained",sample.sourceText==="न मा"&&sample.sourceTextPreserved],
    ["phonetic source spans retained",sample.phoneticTimeline.every(e=>Number.isInteger(e.sourceStart)&&Number.isInteger(e.sourceEnd))],
    ["bridge passes duration and source mapping",pcm.frameCount===sample.samples.length&&pcm.phoneticTimeline.length===3],
    ["PCM analysis returns measured reference",reference.medianF0Hz>=145&&reference.medianF0Hz<=295&&reference.measuredPitchFrames>0],
    ["bridge owns a copied PCM buffer",pcm.samples!==sample.samples&&isolated.sampleCount===sample.samples.length],
    ["exact allocated frame count",sample.frameCount===sample.samples.length],
    ["no pretrained model or network",sample.pretrainedModel===false&&sample.externalNetworkRequests===0],
    ...analyzerChecks.map(([name,passed])=>["integrated-"+name,passed])
  ];
  const failed=checks.filter(x=>!x[1]);
  bridge.dispose();
  return Object.freeze({module:"local-tts-pcm-engine",status:failed.length?"FAILED":"PASSED",total:checks.length,passed:checks.length-failed.length,failed:failed.length,checks:Object.freeze(checks.map(x=>Object.freeze({name:x[0],passed:Boolean(x[1])})))});
}
