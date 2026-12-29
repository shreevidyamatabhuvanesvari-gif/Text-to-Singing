/**
 * Explicitly scoped Hindustani music planner.
 * Profiles are rule-driven teaching/engineering presets, not a complete gharana model.
 * Pitch offsets are semitones relative to Sa; durations are tala-matra fractions.
 */
const RAGAS=Object.freeze({
 yaman:Object.freeze({name:"Yaman",thaat:"Kalyan",ascending:[0,2,4,6,7,9,11],descending:[11,9,7,6,4,2,0],vadi:4,samvadi:11,allowed:[0,2,4,6,7,9,11],pakad:[4,6,7,6,4,2,0],notes:"Tivra Ma; profile is a simplified aroha-avaroha grammar."}),
 bhairav:Object.freeze({name:"Bhairav",thaat:"Bhairav",ascending:[0,1,4,5,7,8,11],descending:[11,8,7,5,4,1,0],vadi:1,samvadi:7,allowed:[0,1,4,5,7,8,11],pakad:[0,1,4,5,4,1,0],notes:"Komal Re and Dha; andolan is not yet synthesized."}),
 kafi:Object.freeze({name:"Kafi",thaat:"Kafi",ascending:[0,2,3,5,7,9,10],descending:[10,9,7,5,3,2,0],vadi:4,samvadi:10,allowed:[0,2,3,5,7,9,10],pakad:[3,5,7,9,7,5,3,2,0],notes:"Komal Ga and Ni; ornamentation is not yet synthesized."})
});
const TALAS=Object.freeze({
 teentaal:Object.freeze({name:"Teentaal",matras:16,vibhag:[4,4,4,4],clap:[0,4,12],khali:[8],theka:["Dha","Dhin","Dhin","Dha","Dha","Dhin","Dhin","Dha","Dha","Tin","Tin","Ta","Ta","Dhin","Dhin","Dha"]}),
 dadra:Object.freeze({name:"Dadra",matras:6,vibhag:[3,3],clap:[0],khali:[3],theka:["Dha","Dhi","Na","Dha","Tu","Na"]}),
 keherwa:Object.freeze({name:"Keherwa",matras:8,vibhag:[4,4],clap:[0],khali:[4],theka:["Dha","Ge","Na","Ti","Na","Ka","Dhi","Na"]})
});
const freezeDeep=o=>{if(o&&typeof o==="object"){Object.values(o).forEach(freezeDeep);Object.freeze(o);}return o;};
function pickScaleNote(profile,index,direction){const scale=direction==="ascending"?profile.ascending:profile.descending;return scale[index%scale.length];}
export function planHindustaniMusic(events,{raga="yaman",tala="teentaal",tempo=1,baseMatras=1}={}){
 const rp=RAGAS[raga],tp=TALAS[tala];if(!rp)throw new RangeError("Unsupported raga profile: "+raga);if(!tp)throw new RangeError("Unsupported tala profile: "+tala);
 const musical=events.filter(e=>e.type==="syllable"&&!e.consonantOnly);
 if(!musical.length)return Object.freeze({supported:false,reason:"NO_VOWEL_EVENTS",events:Object.freeze([])});
 let phraseIndex=0,matraCursor=0,prior=0;
 const planned=events.map(event=>{
  if(event.type==="pause"){if(event.reason==="line"||event.reason==="danda"||event.reason==="double-danda"){phraseIndex=0;prior=0;}return Object.freeze({...event,matras:event.duration});}
  if(event.consonantOnly)return Object.freeze({...event,matras:0.18,pitchOffset:prior});
  const direction=(phraseIndex%8)<4?"ascending":"descending";
  const profile=direction==="ascending"?rp.ascending:rp.descending;
  let scaleIndex=phraseIndex%profile.length;
  if(phraseIndex>0&&phraseIndex%7===0)scaleIndex=profile.indexOf(rp.vadi)>=0?profile.indexOf(rp.vadi):scaleIndex;
  let pitchOffset=pickScaleNote(rp,scaleIndex,direction);
  if(!rp.allowed.includes(pitchOffset))throw new Error("Raga grammar emitted an illegal swara");
  const vowelLength=event.vowelLength==="long"?1.65:1;
  const matras=baseMatras*vowelLength;
  const talaPosition=((matraCursor%tp.matras)+tp.matras)%tp.matras;
  const beat=Math.floor(talaPosition);
  const vibhagIndex=tp.vibhag.findIndex((_,i)=>{const start=tp.vibhag.slice(0,i).reduce((a,b)=>a+b,0);return beat>=start&&beat<start+tp.vibhag[i];});
  const ornament = (raga === "yaman" && phraseIndex > 0 && phraseIndex % 3 === 0) ? "light-meend" : "none";
  const result=Object.freeze({...event,pitchOffset,matras,ornament,tala:{name:tp.name,matra:beat+1,cycle:Math.floor(matraCursor/tp.matras)+1,vibhag:vibhagIndex+1,sam:beat===0,khali:tp.khali.includes(beat),bol:tp.theka[beat]}});
  matraCursor+=matras;phraseIndex++;prior=pitchOffset;return result;
 });
 return Object.freeze({supported:true,raga:rp.name,ragaId:raga,tala:tp.name,talaId:tala,matras:tp.matras,vibhag:Object.freeze([...tp.vibhag]),totalMatras:matraCursor,events:Object.freeze(planned),limitations:Object.freeze(["limited-rule-profile-not-complete-raga-grammar","no-ornament-meend-gamak-andolan-yet","tala-theka-is-structural-not-percussion-audio","meter-and-prosody-not-yet-inferred-from-poetry"])});
}
export function getMusicProfiles(){return Object.freeze({ragas:Object.freeze(Object.keys(RAGAS)),talas:Object.freeze(Object.keys(TALAS))});}
export function selfTest(){
 const checks=[
 ["Yaman uses tivra Ma and excludes shuddha Ma",()=>RAGAS.yaman.allowed.includes(6)&&!RAGAS.yaman.allowed.includes(5)],
 ["Bhairav has komal Re and Dha",()=>RAGAS.bhairav.allowed.includes(1)&&RAGAS.bhairav.allowed.includes(8)],
 ["Kafi has komal Ga and Ni",()=>RAGAS.kafi.allowed.includes(3)&&RAGAS.kafi.allowed.includes(10)],
 ["Teentaal has 16 matras and khali at 9",()=>TALAS.teentaal.matras===16&&TALAS.teentaal.khali[0]===8],
 ["Dadra has 6 matras",()=>TALAS.dadra.matras===6],
 ["Keherwa has 8 matras",()=>TALAS.keherwa.matras===8],
 ["planned notes obey selected raga",()=>planHindustaniMusic(Array.from({length:16},(_,i)=>({type:"syllable",vowel:"a",vowelLength:"short",index:i})),{raga:"yaman"}).events.filter(e=>e.type==="syllable").every(e=>RAGAS.yaman.allowed.includes(e.pitchOffset))],
 ["sam and khali are explicit",()=>{const x=planHindustaniMusic(Array.from({length:10},()=>({type:"syllable",vowel:"a",vowelLength:"short"})),{tala:"teentaal"}).events;return x[0].tala.sam&&x[8].tala.khali;}],
 ["unsupported profiles reject",()=>{try{planHindustaniMusic([{type:"syllable",vowel:"a"}],{raga:"unknown"});return false;}catch(e){return e instanceof RangeError;}}]
 ];const results=checks.map(([name,fn])=>({name,passed:Boolean(fn())}));return Object.freeze({status:results.every(x=>x.passed)?"PASSED":"FAILED",passed:results.filter(x=>x.passed).length,failed:results.filter(x=>!x.passed).length,results:Object.freeze(results)});
}
