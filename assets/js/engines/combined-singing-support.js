/* Combined language analysis + local provider integration.
 * Pronunciation and voice-analysis subsystems are private namespaces.
 * One-way dependency: support imports the combined vocal core; core receives analysisTools.
 */
import {
  createVocalSingingEngine,
  selfTest as vocalCoreSelfTest,
  femaleVocalTractSelfTest,
  femaleVoiceCharacterSelfTest
} from "./combined-female-singing-engine.js?v=20261230-01";
import {
  createLocalTtsEngine,
  createPCMAudioBridge,
  selfTest as localTtsSelfTest
} from "./local-tts-pcm-engine.js?v=20261230-01";

function createSanskritPronunciationSubsystem(){
/**
 * Sanskrit orthographic pronunciation analysis.
 * Vedic signs are preserved and identified; this is not a shakha-specific
 * recitation model, sandhi resolver, or phonological syllabifier.
 */
const INDEPENDENT=Object.freeze({"अ":"a","आ":"aa","इ":"i","ई":"ii","उ":"u","ऊ":"uu","ऋ":"vocalicR","ॠ":"vocalicRR","ऌ":"vocalicR","ॡ":"vocalicRR","ए":"e","ऐ":"ai","ओ":"o","औ":"au","ॐ":"o"});
const MATRAS=Object.freeze({"ा":"aa","ि":"i","ी":"ii","ु":"u","ू":"uu","ृ":"vocalicR","ॄ":"vocalicRR","ॢ":"vocalicR","ॣ":"vocalicRR","े":"e","ै":"ai","ो":"o","ौ":"au"});
const VEDIC=Object.freeze(Object.fromEntries(Array.from({length:43},(_,i)=>[String.fromCodePoint(0x1cd0+i),"vedic-mark"])));
const CONSONANT=/^[क-हक़-य़ॹ-ॿ]$/u, MARK=/^[ंःँऽ]$/u, VIRAMA="्", NUKTA="़";
const isConsonant=c=>CONSONANT.test(c),isVowel=c=>Object.hasOwn(INDEPENDENT,c),isMatra=c=>Object.hasOwn(MATRAS,c),isVedic=c=>Object.hasOwn(VEDIC,c);
const isPause=c=>"।॥".includes(c)||/[,;:!?—–-]/u.test(c);
const diagnostic=(code,message,start,end,severity="warning")=>Object.freeze({code,message,start,end,severity});
function analyzeSanskritText(input,options={}){
 const source=String(input??""),chars=Array.from(source),events=[],diagnostics=[];let i=0,offset=0;
 const push=(event,start,end)=>events.push(Object.freeze({...event,sourceStart:start,sourceEnd:end}));
 while(i<chars.length){
  const start=offset,c=chars[i];
  if(/\s/u.test(c)){let j=i+1;while(j<chars.length&&/\s/u.test(chars[j]))j++;const value=chars.slice(i,j).join("");push({type:"pause",reason:/[\r\n]/u.test(value)?"line":"word",source:value},start,start+value.length);offset+=value.length;i=j;continue;}
  if(isPause(c)){const reason=c==="।"?"danda":c==="॥"?"double-danda":"punctuation";push({type:"pause",reason,source:c},start,start+1);offset++;i++;continue;}
  if(isVowel(c)){
   let j=i+1,nasal=false,visarga=false,vedicMarks=[];
   while(j<chars.length&&(MARK.test(chars[j])||isVedic(chars[j])||chars[j]==="॑"||chars[j]==="॒")){const m=chars[j++];if(m==="ं"||m==="ँ")nasal=true;if(m==="ः")visarga=true;if(isVedic(m)||m==="॑"||m==="॒")vedicMarks.push(m);}
   const value=chars.slice(i,j).join("");push({type:"akshara",onset:"",vowel:INDEPENDENT[c],vowelLength:/^(आ|ई|ऊ|ॠ|ॡ|ए|ऐ|ओ|औ)$/.test(c)?"long":"short",nasal,visarga,vedicMarks,source:value},start,start+value.length);
   if(vedicMarks.length)diagnostics.push(diagnostic("VEDIC_PROFILE_REQUIRED","वैदिक चिह्न संरक्षित है; शाखा-विशिष्ट गायन अभी उपलब्ध नहीं।",start,start+value.length));
   offset+=value.length;i=j;continue;
  }
  if(isConsonant(c)){
   let j=i,cluster=[],terminalHalant=false;
   while(j<chars.length&&isConsonant(chars[j])){let consonant=chars[j++];if(chars[j]===NUKTA)consonant+=chars[j++];cluster.push(consonant);if(chars[j]!==VIRAMA)break;j++;if(j>=chars.length||!isConsonant(chars[j])){terminalHalant=true;break;}}
   const consonantOnly=terminalHalant;
   let vowel="a",vowelLength="short";
   if(j<chars.length&&isMatra(chars[j])){vowel=MATRAS[chars[j]];vowelLength=/^(ा|ी|ू|ॄ|ॣ|े|ै|ो|ौ)$/.test(chars[j])?"long":"short";j++;}
   else if(consonantOnly){vowel=null;vowelLength=null;}
   let nasal=false,visarga=false,vedicMarks=[];
   while(j<chars.length&&(MARK.test(chars[j])||isVedic(chars[j])||chars[j]==="॑"||chars[j]==="॒")){const m=chars[j++];if(m==="ं"||m==="ँ")nasal=true;if(m==="ः")visarga=true;if(isVedic(m)||m==="॑"||m==="॒")vedicMarks.push(m);}
   const value=chars.slice(i,j).join("");push({type:"akshara",onset:cluster.join(""),vowel,consonantOnly,nasal,visarga,vowelLength,vedicMarks,source:value},start,start+value.length);
   if(vedicMarks.length)diagnostics.push(diagnostic("VEDIC_PROFILE_REQUIRED","वैदिक चिह्न संरक्षित है; शाखा-विशिष्ट गायन अभी उपलब्ध नहीं।",start,start+value.length));
   offset+=value.length;i=j;continue;
  }
  const value=c,dev=/[\u0900-\u097F\u1CD0-\u1CFF]/u.test(c);
  diagnostics.push(diagnostic(dev?"UNSUPPORTED_DEVANAGARI_MARK":"UNSUPPORTED_CHARACTER","इस वर्ण का उच्चारण नियम उपलब्ध नहीं है: "+c,start,start+c.length,"error"));
  push({type:"unsupported",source:c},start,start+c.length);offset+=c.length;i++;
 }
 const aksharas=events.filter(e=>e.type==="akshara");
 return Object.freeze({schemaVersion:1,language:"sa",source,events:Object.freeze(events),aksharaCount:aksharas.length,diagnostics:Object.freeze(diagnostics),supported:diagnostics.every(d=>d.severity!=="error")&&aksharas.length>0,profile:options.profile||"classical-sanskrit-orthographic-v1",limitations:Object.freeze(["orthographic-akshara-segmentation-only","sandhi-resolution-not-implemented","phonological-syllabification-not-implemented","vedic-recitation-profile-not-implemented"])});
}
function selfTest(){
 const checks=[
 ["अंतिम हलन्त सुरक्षित",()=>{const a=analyzeSanskritText("त्").events.find(e=>e.type==="akshara");return a.onset==="त"&&a.consonantOnly&&a.vowel===null}],
 ["स्वतंत्र स्वर",()=>analyzeSanskritText("अ आ इ ई उ ऊ ऋ ॠ ए ऐ ओ औ").aksharaCount===12],
 ["मात्रा और संयुक्ताक्षर",()=>analyzeSanskritText("कर्म क्षेत्र").aksharaCount===4],
 ["अनुस्वार और विसर्ग",()=>{const a=analyzeSanskritText("अं अः").events.filter(e=>e.type==="akshara");return a[0].nasal&&a[1].visarga}],
 ["वैदिक चिह्न संरक्षण",()=>analyzeSanskritText("अ॑").events.some(e=>e.vedicMarks?.includes("॑"))],
 ["स्रोत mapping",()=>{const x=analyzeSanskritText("नमः शिवाय।");return x.events.map(e=>e.source).join("")===x.source}],
 ["असमर्थित वर्ण",()=>!analyzeSanskritText("A").supported]
 ];const results=checks.map(([name,fn])=>({name,passed:Boolean(fn())}));
 return Object.freeze({status:results.every(x=>x.passed)?"PASSED":"FAILED",passed:results.filter(x=>x.passed).length,failed:results.filter(x=>!x.passed).length,results:Object.freeze(results)});
}

return { analyzeSanskritText, selfTest };
}
const SanskritPronunciationSubsystem=createSanskritPronunciationSubsystem();
function createHindiPronunciationSubsystem(){
/**
 * Conservative Hindi orthographic-to-phonetic adapter.
 * Word-final schwa deletion is applied; internal deletion is dictionary-gated.
 * This is a standard-Hindi prototype, not a complete dialect/morphology model.
 */
const V=Object.freeze({"अ":"a","आ":"aa","इ":"i","ई":"ii","उ":"u","ऊ":"uu","ऋ":"vocalicR","ए":"e","ऐ":"ai","ओ":"o","औ":"au"});
const M=Object.freeze({"ा":"aa","ि":"i","ी":"ii","ु":"u","ू":"uu","ृ":"vocalicR","े":"e","ै":"ai","ो":"o","ौ":"au"});
const C=/^[क-हक़-य़]$/u, MARK=/^[ंःँ]$/u, VIR="्", NUK="़";
const P=Object.freeze({"।":"danda","॥":"double-danda",",":"punctuation",";":"punctuation",":":"punctuation",".":"sentence","!":"sentence","?":"sentence","—":"punctuation","–":"punctuation","-":"punctuation"});
const INTERNAL=Object.freeze({"करना":[1],"रखना":[1],"कहना":[1],"चलना":[1],"पढ़ना":[1],"लिखना":[1],"समझना":[1],"अपना":[1],"सपना":[1],"रचना":[1]});
const isC=x=>C.test(x),isMark=x=>MARK.test(x);
function parseWord(word,base,diagnostics){
 const a=Array.from(word),out=[];let i=0;
 while(i<a.length){
  const s=i,c=a[i];
  if(V[c]){i++;let nasal=false,visarga=false;while(i<a.length&&isMark(a[i])){nasal||=a[i]==="ं"||a[i]==="ँ";visarga||=a[i]==="ः";i++;}out.push({type:"akshara",onset:"",vowel:V[c],vowelLength:/^(आ|ई|ऊ|ए|ऐ|ओ|औ)$/.test(c)?"long":"short",nasal,visarga,source:a.slice(s,i).join(""),explicitVowel:true,sourceStart:base+s,sourceEnd:base+i});continue;}
  if(!isC(c)){diagnostics.push({code:"UNSUPPORTED_CHARACTER",message:"असमर्थित हिंदी वर्ण: "+c,start:base+s,end:base+s+1,severity:"error"});out.push({type:"unsupported",source:c,sourceStart:base+s,sourceEnd:base+s+1});i++;continue;}
  const onset=[];let terminal=false;
  while(i<a.length&&isC(a[i])){let x=a[i++];if(a[i]===NUK)x+=a[i++];onset.push(x);if(a[i]!==VIR)break;i++;if(i>=a.length||!isC(a[i])){terminal=true;break;}onset[onset.length-1]+=VIR;}
  if(terminal){out.push({type:"akshara",onset:onset.join(""),vowel:null,vowelLength:null,consonantOnly:true,source:a.slice(s,i).join(""),explicitVowel:false,sourceStart:base+s,sourceEnd:base+i});continue;}
  let vowel="a",vowelLength="short",explicitVowel=false;
  if(i<a.length&&M[a[i]]){vowel=M[a[i]];vowelLength=/^(ा|ी|ू|े|ै|ो|ौ)$/.test(a[i])?"long":"short";explicitVowel=true;i++;}
  else if(a[i]===VIR){i++;out.push({type:"akshara",onset:onset.join(""),vowel:null,vowelLength:null,consonantOnly:true,source:a.slice(s,i).join(""),explicitVowel:false,sourceStart:base+s,sourceEnd:base+i});continue;}
  let nasal=false,visarga=false;while(i<a.length&&isMark(a[i])){nasal||=a[i]==="ं"||a[i]==="ँ";visarga||=a[i]==="ः";i++;}
  out.push({type:"akshara",onset:onset.join(""),vowel,vowelLength,nasal,visarga,source:a.slice(s,i).join(""),explicitVowel,sourceStart:base+s,sourceEnd:base+i});
 }
 const del=INTERNAL[word]||[];
 out.forEach((e,n)=>{if(e.type!=="akshara"||e.vowel!=="a"||e.explicitVowel)return;if(n===out.length-1||del.includes(n)){e.deletedSchwa=true;e.vowel=null;e.vowelLength=null;e.consonantOnly=true;diagnostics.push({code:n===out.length-1?"HINDI_FINAL_SCHWA_DELETED":"HINDI_LEXICAL_SCHWA_DELETED",message:"हिंदी schwa deletion: "+e.source,start:e.sourceStart,end:e.sourceEnd,severity:"info"});}});
 return out.map(Object.freeze);
}
function analyzeHindiText(input){
 const source=String(input??""),a=Array.from(source),events=[],diagnostics=[];let i=0,offset=0;
 while(i<a.length){const c=a[i];if(/\s/u.test(c)){const s=offset;let value="";while(i<a.length&&/\s/u.test(a[i])){value+=a[i++];offset++;}events.push(Object.freeze({type:"pause",reason:/[\r\n]/u.test(value)?"line":"word",source:value,sourceStart:s,sourceEnd:offset}));continue;}
 if(P[c]){events.push(Object.freeze({type:"pause",reason:P[c],source:c,sourceStart:offset,sourceEnd:offset+1}));i++;offset++;continue;}
 const s=i;while(i<a.length&&!/\s/u.test(a[i])&&!P[a[i]])i++;const word=a.slice(s,i).join("");events.push(...parseWord(word,offset,diagnostics));offset+=word.length;}
 const count=events.filter(e=>e.type==="akshara").length;
 return Object.freeze({schemaVersion:1,language:"hi",source,events:Object.freeze(events),aksharaCount:count,diagnostics:Object.freeze(diagnostics),supported:count>0&&diagnostics.every(d=>d.severity!=="error"),profile:"modern-standard-hindi-conservative-schwa-v1",limitations:Object.freeze(["internal-schwa-deletion-is-dictionary-gated","dialect-and-morphology-not-fully-modeled","sandhi-not-implemented","loanwords-and-proper-names-need-reviewed-lexicon"])});
}
function selfTest(){
 const checks=[
 ["independent vowels",()=>analyzeHindiText("अ आ इ ई उ ऊ ए ऐ ओ औ").aksharaCount===10],
 ["matras",()=>analyzeHindiText("का कि की कु कू").events.filter(e=>e.type==="akshara").map(e=>e.vowel).join(",")==="aa,i,ii,u,uu"],
 ["final schwa",()=>analyzeHindiText("कमल").events.filter(e=>e.type==="akshara").at(-1).consonantOnly===true],
 ["lexical internal schwa",()=>analyzeHindiText("करना").events.filter(e=>e.type==="akshara")[1].deletedSchwa===true],
 ["explicit long vowel",()=>analyzeHindiText("राजा").events.filter(e=>e.type==="akshara").at(-1).vowel==="aa"],
 ["nasal and visarga",()=>{const x=analyzeHindiText("अं अँ अः").events.filter(e=>e.type==="akshara");return x[0].nasal&&x[1].nasal&&x[2].visarga;}],
 ["cluster",()=>analyzeHindiText("शक्ति").events.filter(e=>e.type==="akshara").some(e=>e.onset==="क्त")],
 ["source spans",()=>{const s="नमक खाओ।",x=analyzeHindiText(s);return x.events.map(e=>e.source).join("")===s&&x.events.every(e=>s.slice(e.sourceStart,e.sourceEnd)===e.source);}],
 ["unsupported Latin",()=>!analyzeHindiText("नमक hello").supported],
 ["empty input",()=>!analyzeHindiText("   ").supported]
 ];const results=checks.map(([name,fn])=>({name,passed:Boolean(fn())}));return Object.freeze({status:results.every(x=>x.passed)?"PASSED":"FAILED",passed:results.filter(x=>x.passed).length,failed:results.filter(x=>!x.passed).length,results:Object.freeze(results)});
}

return { analyzeHindiText, selfTest };
}
const HindiPronunciationSubsystem=createHindiPronunciationSubsystem();
function createFemaleVoiceProfileAnalyzerSubsystem(){
/* Swar-Sadhika — Female Voice Profile Analyzer (Part 2)
 * Model-free, offline analysis of a consented local voice recording.
 * Extracts conservative source and resonance descriptors for the local
 * source-filter synthesizer. This is acoustic profiling, not voice cloning.
 * No network, model, server, file upload, or external dependency.
 */

const FEMALE_VOICE_PROFILE_ANALYZER_VERSION = "0.1.0";
const FEMALE_VOICE_PROFILE_ANALYZER_ID = "SWR-FEMALE-VOICE-PROFILE-ANALYZER-P2-01";

const DEFAULT_SAMPLE_RATE = 16000;
const FRAME_SIZE = 512;
const HOP_SIZE = 256;
const MAX_ANALYSIS_SECONDS = 12;
const FORMANT_BANDS = Object.freeze([
  Object.freeze([250, 1100]),
  Object.freeze([850, 2800]),
  Object.freeze([1600, 3800]),
  Object.freeze([2800, 5000])
]);
const REFERENCE_RESONANCES = Object.freeze([700, 1600, 2800, 3900]);

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const position = clamp(fraction, 0, 1) * (sorted.length - 1);
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const ratio = position - lower;
  return sorted[lower] * (1 - ratio) + sorted[upper] * ratio;
}

function readInput(source, options = {}) {
  if (!source) throw new TypeError("स्थानीय आवाज़ रिकॉर्डिंग उपलब्ध कराएँ।");
  let sampleRate = finite(source.sampleRate, finite(options.sampleRate, 0));
  let channelCount = Math.max(1, Math.floor(finite(source.numberOfChannels, 1)));
  const isAudioBuffer = typeof source.getChannelData === "function" &&
    Number.isFinite(source.length) && sampleRate > 0;

  if (!isAudioBuffer) {
    const samples = source.samples || source.channelData || source.data || source;
    if (!(samples instanceof Float32Array) &&
        !(samples instanceof Float64Array) &&
        !(samples instanceof Int16Array) &&
        !(samples instanceof Int32Array)) {
      throw new TypeError("Analyzer को AudioBuffer या typed-array ऑडियो चाहिए।");
    }
    sampleRate = finite(source.sampleRate, finite(options.sampleRate, 0));
    if (!(sampleRate >= 8000 && sampleRate <= 192000)) {
      throw new RangeError("ऑडियो की sample rate 8–192 kHz के बीच होनी चाहिए।");
    }
    channelCount = 1;
    const start = Math.max(0, Math.floor(finite(options.startSeconds, 0) * sampleRate));
    const requestedEnd = finite(options.endSeconds, samples.length / sampleRate) * sampleRate;
    const end = Math.min(samples.length, Math.max(start, Math.floor(requestedEnd)));
    return { channels: [samples.subarray ? samples.subarray(start, end) : samples.slice(start, end)], sampleRate };
  }

  if (!(sampleRate >= 8000 && sampleRate <= 192000)) {
    throw new RangeError("ऑडियो की sample rate 8–192 kHz के बीच होनी चाहिए।");
  }
  const startFrame = Math.max(0, Math.floor(finite(options.startSeconds, 0) * sampleRate));
  const requestedEndFrame = Math.floor(finite(options.endSeconds, source.length / sampleRate) * sampleRate);
  const endFrame = Math.min(source.length, Math.max(startFrame, requestedEndFrame));
  const channels = [];
  for (let channel = 0; channel < channelCount; channel += 1) {
    channels.push(source.getChannelData(channel).subarray(startFrame, endFrame));
  }
  return { channels, sampleRate };
}

function makeMonoAnalysisSignal(input, options = {}) {
  const channels = input.channels;
  if (!channels.length || !channels[0].length) {
    throw new RangeError("विश्लेषण के लिए रिकॉर्डिंग में ऑडियो अवधि उपलब्ध नहीं है।");
  }
  const sourceLength = Math.min(...channels.map(channel => channel.length));
  const decimation = Math.max(1, Math.ceil(input.sampleRate / DEFAULT_SAMPLE_RATE));
  const analysisRate = input.sampleRate / decimation;
  const maxSamples = Math.floor(MAX_ANALYSIS_SECONDS * analysisRate);
  const availableSamples = Math.ceil(sourceLength / decimation);
  const targetLength = Math.min(availableSamples, maxSamples);
  const mono = new Float32Array(targetLength);
  let peak = 0;
  let squareSum = 0;

  for (let outputIndex = 0; outputIndex < targetLength; outputIndex += 1) {
    const sourceStart = outputIndex * decimation;
    const sourceEnd = Math.min(sourceLength, sourceStart + decimation);
    let value = 0;
    let count = 0;
    for (let frame = sourceStart; frame < sourceEnd; frame += 1) {
      let sample = 0;
      for (let channel = 0; channel < channels.length; channel += 1) {
        sample += finite(channels[channel][frame], 0);
      }
      value += sample / channels.length;
      count += 1;
    }
    value /= Math.max(1, count);
    mono[outputIndex] = value;
    peak = Math.max(peak, Math.abs(value));
    squareSum += value * value;
  }

  const rms = Math.sqrt(squareSum / Math.max(1, targetLength));
  if (targetLength < FRAME_SIZE || peak < 0.0001 || rms < 0.00005) {
    throw new RangeError("रिकॉर्डिंग बहुत शांत या छोटी है; स्पष्ट आवाज़ वाला अंश चुनें।");
  }
  return Object.freeze({
    samples: mono,
    sampleRate: analysisRate,
    durationSeconds: targetLength / analysisRate,
    peak,
    rms
  });
}

function analyzePitchFrame(samples, offset, sampleRate) {
  let mean = 0;
  for (let i = 0; i < FRAME_SIZE; i += 1) mean += samples[offset + i];
  mean /= FRAME_SIZE;

  const frame = new Float32Array(FRAME_SIZE);
  let energy = 0;
  for (let i = 0; i < FRAME_SIZE; i += 1) {
    const window = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FRAME_SIZE - 1));
    const value = (samples[offset + i] - mean) * window;
    frame[i] = value;
    energy += value * value;
  }
  const rms = Math.sqrt(energy / FRAME_SIZE);
  if (rms < 0.002) return null;

  const minimumLag = Math.max(2, Math.floor(sampleRate / 700));
  const maximumLag = Math.min(FRAME_SIZE - 3, Math.ceil(sampleRate / 85));
  let bestLag = -1;
  let bestCorrelation = 0;
  const correlations = new Float32Array(maximumLag + 1);

  for (let lag = minimumLag; lag <= maximumLag; lag += 1) {
    let cross = 0;
    let leftEnergy = 0;
    let rightEnergy = 0;
    const limit = FRAME_SIZE - lag;
    for (let i = 0; i < limit; i += 1) {
      const left = frame[i];
      const right = frame[i + lag];
      cross += left * right;
      leftEnergy += left * left;
      rightEnergy += right * right;
    }
    const denominator = Math.sqrt(leftEnergy * rightEnergy);
    const correlation = denominator > 1e-12 ? cross / denominator : 0;
    correlations[lag] = correlation;
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestLag = lag;
    }
  }

  if (bestLag < 0 || bestCorrelation < 0.34) return null;
  let refinedLag = bestLag;
  if (bestLag > minimumLag && bestLag < maximumLag) {
    const left = correlations[bestLag - 1];
    const center = correlations[bestLag];
    const right = correlations[bestLag + 1];
    const denominator = left - 2 * center + right;
    if (Math.abs(denominator) > 1e-8) {
      refinedLag += clamp(0.5 * (left - right) / denominator, -0.5, 0.5);
    }
  }
  return Object.freeze({
    frequencyHz: sampleRate / refinedLag,
    confidence: clamp(bestCorrelation, 0, 1),
    rms
  });
}

function fft(real, imaginary) {
  const size = real.length;
  let j = 0;
  for (let i = 1; i < size; i += 1) {
    let bit = size >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const realValue = real[i];
      real[i] = real[j];
      real[j] = realValue;
      const imaginaryValue = imaginary[i];
      imaginary[i] = imaginary[j];
      imaginary[j] = imaginaryValue;
    }
  }

  for (let length = 2; length <= size; length <<= 1) {
    const angle = -2 * Math.PI / length;
    const stepReal = Math.cos(angle);
    const stepImaginary = Math.sin(angle);
    const half = length >> 1;
    for (let start = 0; start < size; start += length) {
      let twiddleReal = 1;
      let twiddleImaginary = 0;
      for (let offset = 0; offset < half; offset += 1) {
        const evenIndex = start + offset;
        const oddIndex = evenIndex + half;
        const oddReal = real[oddIndex] * twiddleReal - imaginary[oddIndex] * twiddleImaginary;
        const oddImaginary = real[oddIndex] * twiddleImaginary + imaginary[oddIndex] * twiddleReal;
        real[oddIndex] = real[evenIndex] - oddReal;
        imaginary[oddIndex] = imaginary[evenIndex] - oddImaginary;
        real[evenIndex] += oddReal;
        imaginary[evenIndex] += oddImaginary;
        const nextReal = twiddleReal * stepReal - twiddleImaginary * stepImaginary;
        twiddleImaginary = twiddleReal * stepImaginary + twiddleImaginary * stepReal;
        twiddleReal = nextReal;
      }
    }
  }
}

function analyzeSpectrum(samples, sampleRate, frameOffsets) {
  const fftSize = 1024;
  const magnitude = new Float64Array(fftSize / 2 + 1);
  const usedFrames = frameOffsets.slice(0, 48);
  for (const offset of usedFrames) {
    const real = new Float64Array(fftSize);
    const imaginary = new Float64Array(fftSize);
    let mean = 0;
    for (let i = 0; i < fftSize; i += 1) mean += samples[offset + i] || 0;
    mean /= fftSize;
    for (let i = 0; i < fftSize; i += 1) {
      const value = (samples[offset + i] || 0) - mean;
      real[i] = value * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (fftSize - 1)));
    }
    fft(real, imaginary);
    for (let bin = 0; bin < magnitude.length; bin += 1) {
      magnitude[bin] += Math.hypot(real[bin], imaginary[bin]) / fftSize;
    }
  }
  if (!usedFrames.length) throw new RangeError("स्पेक्ट्रल विश्लेषण के लिए स्पष्ट voiced frame उपलब्ध नहीं है।");
  for (let bin = 0; bin < magnitude.length; bin += 1) magnitude[bin] /= usedFrames.length;

  const smoothed = new Float64Array(magnitude.length);
  for (let bin = 0; bin < magnitude.length; bin += 1) {
    let total = 0;
    let count = 0;
    for (let neighbour = Math.max(0, bin - 2); neighbour <= Math.min(magnitude.length - 1, bin + 2); neighbour += 1) {
      total += magnitude[neighbour];
      count += 1;
    }
    smoothed[bin] = total / Math.max(1, count);
  }

  const binWidth = sampleRate / fftSize;
  const bands = FORMANT_BANDS.map(([minimumHz, maximumHz]) => {
    const first = Math.max(1, Math.ceil(minimumHz / binWidth));
    const last = Math.min(smoothed.length - 1, Math.floor(maximumHz / binWidth));
    let sum = 0;
    let count = 0;
    let peakBin = first;
    for (let bin = first; bin <= last; bin += 1) {
      sum += smoothed[bin];
      count += 1;
      if (smoothed[bin] > smoothed[peakBin]) peakBin = bin;
    }
    return Object.freeze({
      meanMagnitude: sum / Math.max(1, count),
      peakHz: peakBin * binWidth
    });
  });

  const logarithmicPoints = [];
  let totalMagnitude = 0;
  let weightedFrequency = 0;
  for (let bin = Math.max(1, Math.ceil(250 / binWidth)); bin < smoothed.length; bin += 1) {
    const frequency = bin * binWidth;
    if (frequency > 5000) break;
    const value = smoothed[bin];
    totalMagnitude += value;
    weightedFrequency += value * frequency;
    if (frequency >= 350) {
      logarithmicPoints.push({
        x: Math.log2(frequency),
        y: 20 * Math.log10(Math.max(1e-8, value))
      });
    }
  }

  let meanX = 0;
  let meanY = 0;
  logarithmicPoints.forEach(point => { meanX += point.x; meanY += point.y; });
  meanX /= Math.max(1, logarithmicPoints.length);
  meanY /= Math.max(1, logarithmicPoints.length);
  let numerator = 0;
  let denominator = 0;
  logarithmicPoints.forEach(point => {
    numerator += (point.x - meanX) * (point.y - meanY);
    denominator += (point.x - meanX) * (point.x - meanX);
  });
  const spectralSlopeDbPerOctave = denominator > 1e-8 ? numerator / denominator : -6;
  const centroidHz = totalMagnitude > 1e-8 ? weightedFrequency / totalMagnitude : 0;
  const bandMean = bands.map(item => item.meanMagnitude);
  const referenceLevel = Math.max(1e-8, median(bandMean));
  const formantGainScale = bandMean.map(value =>
    clamp(1 + 0.018 * (20 * Math.log10(Math.max(1e-8, value) / referenceLevel)), 0.82, 1.18));
  const resonanceScale = bands.map((item, index) =>
    clamp(item.peakHz / REFERENCE_RESONANCES[index], 0.92, 1.08));

  return Object.freeze({
    centroidHz,
    spectralSlopeDbPerOctave,
    resonancePeaksHz: Object.freeze(bands.map(item => item.peakHz)),
    resonanceScale: Object.freeze(resonanceScale),
    formantGainScale: Object.freeze(formantGainScale)
  });
}

function normalizeFemaleVoiceProfile(profile) {
  if (!profile || profile.analyzerId !== FEMALE_VOICE_PROFILE_ANALYZER_ID) return null;
  const medianF0Hz = finite(profile.medianF0Hz, 0);
  const periodicity = finite(profile.periodicity, 0);
  const spectralSlopeDbPerOctave = finite(profile.spectralSlopeDbPerOctave, -6);
  const resonanceScale = Array.isArray(profile.resonanceScale)
    ? profile.resonanceScale.slice(0, 4).map(value => clamp(finite(value, 1), 0.92, 1.08))
    : [];
  const formantGainScale = Array.isArray(profile.formantGainScale)
    ? profile.formantGainScale.slice(0, 4).map(value => clamp(finite(value, 1), 0.82, 1.18))
    : [];
  if (!(medianF0Hz >= 85 && medianF0Hz <= 700) ||
      resonanceScale.length !== 4 || formantGainScale.length !== 4) return null;

  return Object.freeze({
    analyzerId: FEMALE_VOICE_PROFILE_ANALYZER_ID,
    analyzerVersion: FEMALE_VOICE_PROFILE_ANALYZER_VERSION,
    medianF0Hz: clamp(medianF0Hz, 85, 700),
    lowF0Hz: clamp(finite(profile.lowF0Hz, medianF0Hz), 85, 700),
    highF0Hz: clamp(finite(profile.highF0Hz, medianF0Hz), 85, 700),
    voicedFrameRatio: clamp(finite(profile.voicedFrameRatio, 0), 0, 1),
    periodicity: clamp(periodicity, 0, 1),
    pitchVariationCents: clamp(finite(profile.pitchVariationCents, 0), 0, 1200),
    spectralCentroidHz: clamp(finite(profile.spectralCentroidHz, 0), 0, 8000),
    spectralSlopeDbPerOctave: clamp(spectralSlopeDbPerOctave, -48, 12),
    resonancePeaksHz: Object.freeze((Array.isArray(profile.resonancePeaksHz) ? profile.resonancePeaksHz : REFERENCE_RESONANCES)
      .slice(0, 4).map(value => clamp(finite(value, 1000), 150, 8000))),
    resonanceScale: Object.freeze(resonanceScale),
    formantGainScale: Object.freeze(formantGainScale),
    sourceSettings: Object.freeze({
      spectralTilt: clamp(1.12 + (-spectralSlopeDbPerOctave - 6) * 0.012, 0.9, 1.45),
      breathiness: clamp(0.025 + (1 - periodicity) * 0.11, 0.02, 0.16),
      humanizeCents: clamp(finite(profile.pitchVariationCents, 15) * 0.12, 0.8, 5)
    }),
    localOnly: true,
    modelLoaded: false,
    externalNetworkRequests: 0
  });
}

function analyzeFemaleVoiceProfile(source, options = {}) {
  const input = readInput(source, options);
  const mono = makeMonoAnalysisSignal(input, options);
  const samples = mono.samples;
  const pitchFrames = [];
  const spectralOffsets = [];
  let frameCount = 0;

  for (let offset = 0; offset + FRAME_SIZE <= samples.length; offset += HOP_SIZE) {
    const frame = analyzePitchFrame(samples, offset, mono.sampleRate);
    frameCount += 1;
    if (frame && frame.frequencyHz >= 85 && frame.frequencyHz <= 700) {
      pitchFrames.push(frame);
      if (spectralOffsets.length < 48 && frame.rms > 0.005) spectralOffsets.push(offset);
    }
  }

  if (pitchFrames.length < 4) {
    throw new RangeError("रिकॉर्डिंग में पर्याप्त स्पष्ट स्वर नहीं मिला; सहेली की लगातार गाई हुई ध्वनि चुनें।");
  }

  const pitches = pitchFrames.map(frame => frame.frequencyHz);
  const medianF0Hz = median(pitches);
  const pitchVariationCents = median(pitches.map(value =>
    Math.abs(1200 * Math.log2(value / Math.max(1, medianF0Hz)))) ) * 1.4826;
  const periodicity = median(pitchFrames.map(frame => frame.confidence));
  const spectrum = analyzeSpectrum(samples, mono.sampleRate, spectralOffsets);
  const profile = {
    analyzerId: FEMALE_VOICE_PROFILE_ANALYZER_ID,
    analyzerVersion: FEMALE_VOICE_PROFILE_ANALYZER_VERSION,
    medianF0Hz,
    lowF0Hz: percentile(pitches, 0.10),
    highF0Hz: percentile(pitches, 0.90),
    voicedFrameRatio: pitchFrames.length / Math.max(1, frameCount),
    periodicity,
    pitchVariationCents,
    spectralCentroidHz: spectrum.centroidHz,
    spectralSlopeDbPerOctave: spectrum.spectralSlopeDbPerOctave,
    resonancePeaksHz: spectrum.resonancePeaksHz,
    resonanceScale: spectrum.resonanceScale,
    formantGainScale: spectrum.formantGainScale,
    analyzedDurationSeconds: mono.durationSeconds,
    sourceSampleRate: input.sampleRate,
    analysisSampleRate: mono.sampleRate,
    localOnly: true,
    modelLoaded: false,
    externalNetworkRequests: 0
  };
  const normalized = normalizeFemaleVoiceProfile(profile);
  if (!normalized) throw new Error("रिकॉर्डिंग से विश्वसनीय Voice Profile तैयार नहीं हो सका।");
  return Object.freeze({
    ...normalized,
    analyzedDurationSeconds: mono.durationSeconds,
    sourceSampleRate: input.sampleRate,
    analysisSampleRate: mono.sampleRate
  });
}

function selfTest() {
  const checks = [];
  const add = (name, passed) => checks.push(Object.freeze({ name, passed: Boolean(passed) }));
  const sampleRate = 16000;
  const duration = 1.6;
  const samples = new Float32Array(Math.floor(sampleRate * duration));
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / sampleRate;
    const envelope = 0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, time / duration));
    samples[index] = envelope * (
      0.24 * Math.sin(2 * Math.PI * 220 * time) +
      0.09 * Math.sin(2 * Math.PI * 440 * time) +
      0.035 * Math.sin(2 * Math.PI * 660 * time)
    );
  }

  let profile = null;
  try { profile = analyzeFemaleVoiceProfile({ samples, sampleRate }); }
  catch (_) {}
  add("local-recording-profile-created", Boolean(profile));
  add("fundamental-frequency-estimated-near-220-hz",
    Boolean(profile && Math.abs(profile.medianF0Hz - 220) < 18));
  add("four-resonance-bands-returned",
    Boolean(profile && profile.resonancePeaksHz.length === 4 && profile.formantGainScale.length === 4));
  add("profile-normalizer-preserves-valid-profile",
    Boolean(profile && normalizeFemaleVoiceProfile(profile)));
  add("model-free-and-network-free-contract",
    Boolean(profile && profile.localOnly && profile.modelLoaded === false && profile.externalNetworkRequests === 0));

  let silenceRejected = false;
  try {
    analyzeFemaleVoiceProfile({ samples: new Float32Array(sampleRate), sampleRate });
  } catch (_) { silenceRejected = true; }
  add("silence-rejected-without-fabricated-profile", silenceRejected);

  return Object.freeze({
    module: "female-voice-profile-analyzer-part2",
    version: FEMALE_VOICE_PROFILE_ANALYZER_VERSION,
    status: checks.every(item => item.passed) ? "PASSED" : "FAILED",
    total: checks.length,
    passed: checks.filter(item => item.passed).length,
    failed: checks.filter(item => !item.passed).length,
    checks: Object.freeze(checks)
  });
}

return { FEMALE_VOICE_PROFILE_ANALYZER_VERSION, FEMALE_VOICE_PROFILE_ANALYZER_ID, normalizeFemaleVoiceProfile, analyzeFemaleVoiceProfile, selfTest };
}
const FemaleVoiceProfileAnalyzerSubsystem=createFemaleVoiceProfileAnalyzerSubsystem();

export const COMBINED_SINGING_SUPPORT_VERSION="0.1.0";
export const COMBINED_SINGING_SUPPORT_ID="SWR-COMBINED-SINGING-SUPPORT-01";

// Public, read-only language-analysis API used by the app and its regression tests.
export const analyzeSanskritText=SanskritPronunciationSubsystem.analyzeSanskritText;
export const sanskritPronunciationSelfTest=SanskritPronunciationSubsystem.selfTest;
export const analyzeHindiText=HindiPronunciationSubsystem.analyzeHindiText;
export const hindiPronunciationSelfTest=HindiPronunciationSubsystem.selfTest;
export { femaleVocalTractSelfTest, femaleVoiceCharacterSelfTest };
const PROVIDER_ID="swar-sadhika-local-female-dsp-v2";
const SUPPORTED_LANGUAGES=Object.freeze(["sa","hi"]);

export function createAnalysisTools(){
  return Object.freeze({
    analyzeSanskritText:SanskritPronunciationSubsystem.analyzeSanskritText,
    analyzeHindiText:HindiPronunciationSubsystem.analyzeHindiText,
    analyzeFemaleVoiceProfile:FemaleVoiceProfileAnalyzerSubsystem.analyzeFemaleVoiceProfile,
    normalizeFemaleVoiceProfile:FemaleVoiceProfileAnalyzerSubsystem.normalizeFemaleVoiceProfile,
    FEMALE_VOICE_PROFILE_ANALYZER_VERSION:FemaleVoiceProfileAnalyzerSubsystem.FEMALE_VOICE_PROFILE_ANALYZER_VERSION,
    femaleVoiceProfileSelfTest:FemaleVoiceProfileAnalyzerSubsystem.selfTest
  });
}
export function combinedSupportSelfTest(){
  const tools=createAnalysisTools();
  const tests=[
    ["Sanskrit pronunciation",SanskritPronunciationSubsystem.selfTest()],
    ["Hindi pronunciation",HindiPronunciationSubsystem.selfTest()],
    ["Vocal tract subsystem",femaleVocalTractSelfTest()],
    ["Voice character subsystem",femaleVoiceCharacterSelfTest()],
    ["Voice profile analyzer",FemaleVoiceProfileAnalyzerSubsystem.selfTest()],
    ["Local TTS and PCM bridge",localTtsSelfTest({analyzers:tools})],
    ["Combined vocal core",vocalCoreSelfTest({analysisTools:tools})]
  ];
  const failed=tests.filter(([,r])=>!r||r.status!=="PASSED");
  return Object.freeze({
    module:COMBINED_SINGING_SUPPORT_ID,
    status:failed.length?"FAILED":"PASSED",
    subsystems:Object.freeze(tests.map(([name,result])=>Object.freeze({name,status:result?.status||"MISSING",passed:result?.passed??0,failed:result?.failed??1}))),
    failed:failed.length
  });
}
export function registerLocalSingingProvider(options={}){
  const target=options.target||(typeof window!=="undefined"?window:globalThis);
  const orchestrator=options.orchestrator||target.TextToSingingEngine;
  if(!orchestrator||typeof orchestrator.registerProvider!=="function"){
    throw new Error("मूल TextToSingingEngine orchestrator उपलब्ध नहीं है; स्थानीय provider register नहीं किया गया।");
  }
  if(target.TextToSingingLocalProvider&&target.TextToSingingLocalProvider.id===PROVIDER_ID){
    return target.TextToSingingLocalProvider;
  }
  const analysisTools=createAnalysisTools();
  const localTts=createLocalTtsEngine({analyzers:analysisTools,target});
  const pcmBridge=createPCMAudioBridge();
  const singingEngine=createVocalSingingEngine({target,analysisTools});
  let activeRequest=null;
  let disposed=false;
  let lastReference=null;
  const diagnostics=combinedSupportSelfTest();
  if(diagnostics.status!=="PASSED"){
    localTts.dispose();pcmBridge.dispose();
    throw new Error("Combined local singing support self-test विफल; provider register नहीं हुआ।");
  }
  const provider=Object.freeze({
    id:PROVIDER_ID,
    local:true,
    offline:true,
    capabilities:Object.freeze({
      languages:SUPPORTED_LANGUAGES,
      output:"singing",
      voiceGender:"female",
      voiceStyle:"melodic",
      voiceTarget:"female",
      voiceStyleDetail:"melodic-synthetic-DSP",
      humanVoiceIdentity:"not-claimed",
      ttsReference:"local-rule-based-formant-PCM"
    }),
    async singLine(request){
      if(disposed)throw new Error("स्थानीय गायन प्रदाता बंद है।");
      if(!request||typeof request.text!=="string"||!request.text.trim())throw new Error("गायन के लिए मूल पाठ उपलब्ध नहीं है।");
      if(request.language!=="sa"&&request.language!=="hi")throw new Error("केवल संस्कृत और हिन्दी समर्थित हैं।");
      if(request.signal?.aborted)return Object.freeze({schemaVersion:1,status:"cancelled",completed:false,cancelled:true});
      if(activeRequest)throw new Error("पिछली पंक्ति का ऑडियो अभी चल रहा है।");
      const record={sessionId:request.sessionId,lineIndex:request.lineIndex};
      activeRequest=record;
      try{
        const analysis=(request.language==="sa"?analysisTools.analyzeSanskritText:analysisTools.analyzeHindiText)(request.text);
        if(!analysis.supported){
          const error=new Error("मूल पाठ के कुछ वर्णों के लिए उच्चारण नियम उपलब्ध नहीं हैं।");
          error.code=request.language==="sa"?"SANSKRIT_UNSUPPORTED_INPUT":"HINDI_UNSUPPORTED_INPUT";
          throw error;
        }
        const utterance=localTts.synthesize(request.text,{language:request.language,analysis});
        const bridgedPCM=pcmBridge.validate(utterance);
        const speechReference=pcmBridge.analyzeReference(bridgedPCM);
        lastReference=Object.freeze({sampleRate:bridgedPCM.sampleRate,frameCount:bridgedPCM.frameCount,
          durationSeconds:bridgedPCM.durationSeconds,medianF0Hz:speechReference.medianF0Hz});
        if(request.signal?.aborted)return Object.freeze({schemaVersion:1,status:"cancelled",completed:false,cancelled:true});
        const result=await singingEngine.sing(request.text,{
          language:request.language,
          pronunciationAnalysis:analysis,
          tempo:0.92,
          noteDurationMs:460,
          speechReference,
          phoneticTimeline:bridgedPCM.phoneticTimeline,
          voiceCharacterPreset:"soft-feminine",
          volume:0.78
        });
        if(request.signal?.aborted)return Object.freeze({schemaVersion:1,status:"cancelled",completed:false,cancelled:true});
        if(!result||result.schemaVersion!==1||result.status!=="completed"||result.completed!==true||result.cancelled!==false){
          const error=new Error("Vocal engine ने सफल completion contract नहीं दिया।");
          error.code="ENGINE_COMPLETION_CONTRACT_VIOLATION";throw error;
        }
        return Object.freeze({schemaVersion:1,status:"completed",completed:true,cancelled:false,lineIndex:request.lineIndex});
      }finally{if(activeRequest===record)activeRequest=null;}
    },
    async cancelLine(request){
      if(!activeRequest)return false;
      if(request?.sessionId&&activeRequest.sessionId!==request.sessionId)return false;
      await singingEngine.stop();activeRequest=null;return true;
    }
  });
  orchestrator.registerProvider(provider);
  const api=Object.freeze({
    id:PROVIDER_ID,
    getStatus(){
      return Object.freeze({
        registered:orchestrator.getStatus().providerRegistered,
        engine:singingEngine.getStatus(),
        selfTest:diagnostics,
        tts:localTts.getStatus(),
        pcmBridge:pcmBridge.getStatus(),
        singingEngine:singingEngine.getStatus(),
        diagnostics,
        lastPCMReference:lastReference,
        disposed
      });
    },
    async dispose(){
      if(disposed)return;
      disposed=true;
      try{await singingEngine.dispose();}
      finally{
        localTts.dispose();pcmBridge.dispose();
        if(typeof orchestrator.unregisterProvider==="function")orchestrator.unregisterProvider(PROVIDER_ID);
        if(target.TextToSingingLocalProvider===api)delete target.TextToSingingLocalProvider;
      }
    }
  });
  target.TextToSingingLocalProvider=api;
  return api;
}
if(typeof window!=="undefined"&&window.TextToSingingEngine&&
   typeof window.TextToSingingEngine.registerProvider==="function"){
  registerLocalSingingProvider({target:window});
}
