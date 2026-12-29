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
const FINAL_SCHWA_EXCEPTIONS=new Set(["यह","वह","अब","जब","तब","सब","मत","बस","तक","घर","मन","धन","वन","जन","जल","फल","हल","कल","पल","कर","पर","भर","सर","डर","मर","चल","मिल","लिख","रख","कह","दे","ले","हो","था","थी","है","हूँ","हैं","और","नमक","कमल","शहर","मगर","अगर","मधुर","सुंदर"]);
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
 out.forEach((e,n)=>{if(e.type!=="akshara"||e.vowel!=="a"||e.explicitVowel)return;if((n===out.length-1&&!FINAL_SCHWA_EXCEPTIONS.has(word))||del.includes(n)){e.deletedSchwa=true;e.vowel=null;e.vowelLength=null;e.consonantOnly=true;diagnostics.push({code:n===out.length-1?"HINDI_FINAL_SCHWA_DELETED":"HINDI_LEXICAL_SCHWA_DELETED",message:"हिंदी schwa deletion: "+e.source,start:e.sourceStart,end:e.sourceEnd,severity:"info"});}});
 return out.map(Object.freeze);
}
export function analyzeHindiText(input){
 const source=String(input??""),a=Array.from(source),events=[],diagnostics=[];let i=0,offset=0;
 while(i<a.length){const c=a[i];if(/\s/u.test(c)){const s=offset;let value="";while(i<a.length&&/\s/u.test(a[i])){value+=a[i++];offset++;}events.push(Object.freeze({type:"pause",reason:/[\r\n]/u.test(value)?"line":"word",source:value,sourceStart:s,sourceEnd:offset}));continue;}
 if(P[c]){events.push(Object.freeze({type:"pause",reason:P[c],source:c,sourceStart:offset,sourceEnd:offset+1}));i++;offset++;continue;}
 const s=i;while(i<a.length&&!/\s/u.test(a[i])&&!P[a[i]])i++;const word=a.slice(s,i).join("");events.push(...parseWord(word,offset,diagnostics));offset+=word.length;}
 const count=events.filter(e=>e.type==="akshara").length;
 return Object.freeze({schemaVersion:1,language:"hi",source,events:Object.freeze(events),aksharaCount:count,diagnostics:Object.freeze(diagnostics),supported:count>0&&diagnostics.every(d=>d.severity!=="error"),profile:"modern-standard-hindi-conservative-schwa-v1",limitations:Object.freeze(["internal-schwa-deletion-is-dictionary-gated","dialect-and-morphology-not-fully-modeled","sandhi-not-implemented","loanwords-and-proper-names-need-reviewed-lexicon"])});
}
export function selfTest(){
 const checks=[
 ["independent vowels",()=>analyzeHindiText("अ आ इ ई उ ऊ ए ऐ ओ औ").aksharaCount===10],
 ["matras",()=>analyzeHindiText("का कि की कु कू").events.filter(e=>e.type==="akshara").map(e=>e.vowel).join(",")==="aa,i,ii,u,uu"],
 ["final schwa",()=>analyzeHindiText("कमल").events.filter(e=>e.type==="akshara").at(-1).consonantOnly===true],
 ["final schwa lexical exception",()=>analyzeHindiText("यह").events.filter(e=>e.type==="akshara").at(-1).vowel==="a"],
 ["lexical internal schwa",()=>analyzeHindiText("करना").events.filter(e=>e.type==="akshara")[1].deletedSchwa===true],
 ["explicit long vowel",()=>analyzeHindiText("राजा").events.filter(e=>e.type==="akshara").at(-1).vowel==="aa"],
 ["nasal and visarga",()=>{const x=analyzeHindiText("अं अँ अः").events.filter(e=>e.type==="akshara");return x[0].nasal&&x[1].nasal&&x[2].visarga;}],
 ["cluster",()=>analyzeHindiText("शक्ति").events.filter(e=>e.type==="akshara").some(e=>e.onset==="क्त")],
 ["source spans",()=>{const s="नमक खाओ।",x=analyzeHindiText(s);return x.events.map(e=>e.source).join("")===s&&x.events.every(e=>s.slice(e.sourceStart,e.sourceEnd)===e.source);}],
 ["unsupported Latin",()=>!analyzeHindiText("नमक hello").supported],
 ["empty input",()=>!analyzeHindiText("   ").supported]
 ];const results=checks.map(([name,fn])=>({name,passed:Boolean(fn())}));return Object.freeze({status:results.every(x=>x.passed)?"PASSED":"FAILED",passed:results.filter(x=>x.passed).length,failed:results.filter(x=>!x.passed).length,results:Object.freeze(results)});
}
