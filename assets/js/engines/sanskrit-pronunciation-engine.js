/**
 * Sanskrit orthographic pronunciation analysis.
 * Vedic signs are preserved and identified; this is not a shakha-specific
 * recitation model, sandhi resolver, or phonological syllabifier.
 */
const INDEPENDENT=Object.freeze({"अ":"a","आ":"aa","इ":"i","ई":"ii","उ":"u","ऊ":"uu","ऋ":"vocalicR","ॠ":"vocalicRR","ऌ":"vocalicR","ॡ":"vocalicRR","ए":"e","ऐ":"ai","ओ":"o","औ":"au","ॐ":"o"});
const MATRAS=Object.freeze({"ा":"aa","ि":"i","ी":"ii","ु":"u","ू":"uu","ृ":"vocalicR","ॄ":"vocalicRR","ॢ":"vocalicR","ॣ":"vocalicRR","े":"e","ै":"ai","ो":"o","ौ":"au"});
const VEDIC_KIND=Object.freeze({
  "॑":"udatta-accent","॒":"anudatta-accent","᳚":"svarita-accent",
  "᳐":"vedic-recitation-mark","᳑":"vedic-recitation-mark","᳒":"vedic-recitation-mark","᳓":"vedic-recitation-mark",
  "᳔":"vedic-recitation-mark","᳕":"vedic-recitation-mark","᳖":"vedic-recitation-mark","᳗":"vedic-recitation-mark",
  "᳘":"vedic-recitation-mark","᳙":"vedic-recitation-mark","᳚":"svarita-accent","᳛":"vedic-recitation-mark",
  "᳜":"vedic-recitation-mark","᳝":"vedic-recitation-mark","᳞":"vedic-recitation-mark","᳟":"vedic-recitation-mark",
  "᳠":"vedic-recitation-mark","᳡":"vedic-recitation-mark","᳢":"vedic-recitation-mark","᳣":"vedic-recitation-mark",
  "᳤":"vedic-recitation-mark","᳥":"vedic-recitation-mark","᳦":"vedic-recitation-mark","᳧":"vedic-recitation-mark",
  "᳨":"vedic-recitation-mark","ᳩ":"vedic-recitation-mark","ᳪ":"vedic-recitation-mark","ᳫ":"vedic-recitation-mark",
  "ᳬ":"vedic-recitation-mark","᳭":"vedic-recitation-mark","ᳮ":"vedic-recitation-mark","ᳯ":"vedic-recitation-mark",
  "ᳰ":"vedic-recitation-mark","ᳱ":"vedic-recitation-mark","ᳲ":"vedic-recitation-mark","ᳳ":"vedic-recitation-mark",
  "᳴":"vedic-recitation-mark","ᳵ":"vedic-recitation-mark","ᳶ":"vedic-recitation-mark","᳷":"vedic-recitation-mark",
  "᳸":"vedic-recitation-mark","᳹":"vedic-recitation-mark","ᳺ":"vedic-recitation-mark","᳻":"vedic-recitation-mark",
  "᳼":"vedic-recitation-mark","᳽":"vedic-recitation-mark","᳾":"vedic-recitation-mark","᳿":"vedic-recitation-mark"
});
const VEDIC=Object.freeze(Object.fromEntries(Array.from({length:43},(_,i)=>[String.fromCodePoint(0x1cd0+i),VEDIC_KIND[String.fromCodePoint(0x1cd0+i)]||"vedic-mark"])));

const CONSONANT=/^[क-हक़-य़ॹ-ॿ]$/u, MARK=/^[ंःँऽ]$/u, VIRAMA="्", NUKTA="़";
const isConsonant=c=>CONSONANT.test(c),isVowel=c=>Object.hasOwn(INDEPENDENT,c),isMatra=c=>Object.hasOwn(MATRAS,c),isVedic=c=>Object.hasOwn(VEDIC,c);
const isPause=c=>"।॥".includes(c)||/[,;:!?—–-]/u.test(c);
const diagnostic=(code,message,start,end,severity="warning")=>Object.freeze({code,message,start,end,severity});
export function analyzeSanskritText(input,options={}){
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
   if(vedicMarks.length)diagnostics.push(diagnostic(vedicMarks.some(m=>VEDIC_KIND[m]==="udatta-accent"||VEDIC_KIND[m]==="anudatta-accent"||VEDIC_KIND[m]==="svarita-accent")?"VEDIC_ACCENT_PROFILE_REQUIRED":"VEDIC_RECITATION_PROFILE_REQUIRED","वैदिक चिह्न संरक्षित है; शाखा-विशिष्ट गायन अभी उपलब्ध नहीं।",start,start+value.length));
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
   if(vedicMarks.length)diagnostics.push(diagnostic(vedicMarks.some(m=>VEDIC_KIND[m]==="udatta-accent"||VEDIC_KIND[m]==="anudatta-accent"||VEDIC_KIND[m]==="svarita-accent")?"VEDIC_ACCENT_PROFILE_REQUIRED":"VEDIC_RECITATION_PROFILE_REQUIRED","वैदिक चिह्न संरक्षित है; शाखा-विशिष्ट गायन अभी उपलब्ध नहीं।",start,start+value.length));
   offset+=value.length;i=j;continue;
  }
  const value=c,dev=/[\u0900-\u097F\u1CD0-\u1CFF]/u.test(c);
  diagnostics.push(diagnostic(dev?"UNSUPPORTED_DEVANAGARI_MARK":"UNSUPPORTED_CHARACTER","इस वर्ण का उच्चारण नियम उपलब्ध नहीं है: "+c,start,start+c.length,"error"));
  push({type:"unsupported",source:c},start,start+c.length);offset+=c.length;i++;
 }
 const aksharas=events.filter(e=>e.type==="akshara");
 return Object.freeze({schemaVersion:1,language:"sa",source,events:Object.freeze(events),aksharaCount:aksharas.length,diagnostics:Object.freeze(diagnostics),supported:diagnostics.every(d=>d.severity!=="error")&&aksharas.length>0,profile:options.profile||"classical-sanskrit-orthographic-v1",limitations:Object.freeze(["orthographic-akshara-segmentation-only","sandhi-resolution-not-implemented","phonological-syllabification-not-implemented","vedic-recitation-profile-not-implemented"])});
}
export function selfTest(){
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
