const API="https://abacus.jasoncameron.dev";
export const NS="sajjad-picu-exams-x7k2";
export const COUNTRIES=[["SA","السعودية"],["AE","الإمارات"],["KW","الكويت"],["QA","قطر"],["BH","البحرين"],["OM","عُمان"],["EG","مصر"],["JO","الأردن"],["IQ","العراق"],["YE","اليمن"],["other","دول أخرى"]];
export const CITIES=[["riyadh","الرياض"],["jeddah","جدة"],["makkah","مكة"],["madinah","المدينة"],["dammam","الدمام"],["khobar","الخبر"],["hofuf","الأحساء/الهفوف"],["other","مدن أخرى"]];
export const REFS=[["direct","مباشر / تطبيق"],["whatsapp","واتساب"],["instagram","إنستغرام"],["google","Google"],["x","X"],["telegram","تلجرام"],["other","مصادر أخرى"]];
const hit=k=>fetch(`${API}/hit/${NS}/${k}`,{cache:"no-store"}).catch(()=>{});
export const getCount=async k=>{try{const r=await fetch(`${API}/get/${NS}/${k}`,{cache:"no-store"});if(!r.ok)return 0;const j=await r.json();return j.value||0}catch{return 0}};
function refBucket(){try{const u=new URLSearchParams(location.search).get("utm_source");const s=(u||document.referrer||"").toLowerCase();if(!s)return"direct";if(s.includes("whatsapp")||s.includes("wa.me"))return"whatsapp";if(s.includes("instagram"))return"instagram";if(s.includes("google"))return"google";if(s.includes("twitter")||s.includes("t.co")||s==="x")return"x";if(s.includes("telegram")||s.includes("t.me"))return"telegram";return"other"}catch{return"direct"}}
function cityBucket(c){const s=(c||"").toLowerCase();if(s.includes("riyadh"))return"riyadh";if(s.includes("jeddah")||s.includes("jiddah"))return"jeddah";if(s.includes("mecca")||s.includes("makkah"))return"makkah";if(s.includes("medina")||s.includes("madinah"))return"madinah";if(s.includes("dammam"))return"dammam";if(s.includes("khobar"))return"khobar";if(s.includes("hofuf")||s.includes("hufuf")||s.includes("ahsa")||s.includes("hasa"))return"hofuf";return"other"}
export function trackVisit(){
 try{
  if(location.hostname==="localhost"||/[?&#]stats\b/.test(location.search+location.hash))return;
  if(sessionStorage.getItem("sj_visit"))return;sessionStorage.setItem("sj_visit","1");
  hit("visits");hit("day-"+new Date().toISOString().slice(0,10));hit("ref-"+refBucket());
  if(!localStorage.getItem("sj_visitor")){localStorage.setItem("sj_visitor","1");hit("uniques")}
  fetch("https://ipwho.is/?fields=success,country_code,city").then(r=>r.json()).then(j=>{
    if(!j||j.success===false)return;
    const cc=COUNTRIES.some(([c])=>c===j.country_code)?j.country_code:"other";
    hit("country-"+cc);hit("city-"+cityBucket(j.city));
  }).catch(()=>{});
 }catch{}
}
