import React,{useEffect,useState} from "react";
import {getCount,COUNTRIES,CITIES,REFS} from "./analytics";
const fmt=(n:any)=>Number(n||0).toLocaleString("en-US");
function Bars({title,rows}:any){const max=Math.max(1,...rows.map((r:any)=>r[1]));return <section style={{marginTop:22}}><h3 style={{margin:"0 0 10px",fontSize:17}}>{title}</h3>{rows.filter((r:any)=>r[1]>0).length===0?<p style={{opacity:.6,margin:0}}>لا بيانات بعد</p>:rows.filter((r:any)=>r[1]>0).sort((a:any,b:any)=>b[1]-a[1]).map(([label,v]:any)=><div key={label} style={{marginBottom:8}}><div style={{display:"flex",justifyContent:"space-between",fontSize:14}}><span>{label}</span><b>{fmt(v)}</b></div><div style={{height:7,borderRadius:99,background:"rgba(127,127,127,.25)",overflow:"hidden"}}><div style={{height:"100%",width:`${Math.round(v/max*100)}%`,background:"linear-gradient(90deg,#0b3d91,#c9a227)",borderRadius:99}}/></div></div>)}</section>}
export default function StatsView({close}:any){
 const [unlocked,setUnlocked]=useState(false);const [pin,setPin]=useState("");const [d,setD]=useState<any>(null);
 useEffect(()=>{if(!unlocked)return;(async()=>{
   const today="day-"+new Date().toISOString().slice(0,10);
   const [visits,uniques,day]=await Promise.all([getCount("visits"),getCount("uniques"),getCount(today)]);
   const load=async(list:any,prefix:string)=>{const out=[];for(const [k,label] of list)out.push([label,await getCount(prefix+k)]);return out};
   const countries=await load(COUNTRIES,"country-");const cities=await load(CITIES,"city-");const refs=await load(REFS,"ref-");
   setD({visits,uniques,day,countries,cities,refs});
 })()},[unlocked]);

  const hasPin=typeof localStorage!=="undefined"&&!!localStorage.getItem("sj_stats_pin");
 const hash=s=>{let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return String(h)};
 if(!unlocked)return <div dir="rtl" style={{position:"fixed",inset:0,zIndex:9999,background:"#071633",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"system-ui,sans-serif",padding:20}}>
  <div style={{maxWidth:340,width:"100%",textAlign:"center"}}><h2>إحصائيات الزيارات</h2>
  <p style={{opacity:.7,fontSize:14}}>{hasPin?"أدخل رمزك الخاص":"أول مرة: اختر رمزًا خاصًا فيك (4 أرقام أو أكثر) واحفظه"}</p>
  <input type="password" inputMode="numeric" value={pin} onChange={e=>setPin(e.target.value)} style={{width:"100%",padding:14,borderRadius:14,border:0,fontSize:18,textAlign:"center",boxSizing:"border-box"}} placeholder="الرمز"/>
  <button onClick={()=>{if(pin.length<4)return;if(!hasPin){localStorage.setItem("sj_stats_pin",hash(pin));setUnlocked(true)}else if(localStorage.getItem("sj_stats_pin")===hash(pin))setUnlocked(true);else alert("الرمز غير صحيح")}} style={{width:"100%",marginTop:12,padding:14,borderRadius:14,border:0,background:"#c9a227",color:"#071633",fontWeight:800,fontSize:16,cursor:"pointer"}}>{hasPin?"دخول":"حفظ الرمز والدخول"}</button>
  <button onClick={close} style={{marginTop:10,background:"none",border:0,color:"#fff",opacity:.7,cursor:"pointer"}}>إغلاق</button></div></div>;
 return <div dir="rtl" style={{position:"fixed",inset:0,zIndex:9999,overflowY:"auto",background:"#071633",color:"#fff",padding:"28px 20px 60px",fontFamily:"system-ui,sans-serif"}}>
  <div style={{maxWidth:560,margin:"0 auto"}}>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><h2 style={{margin:0,fontSize:26}}>إحصائيات الزيارات</h2><button onClick={close} style={{background:"rgba(255,255,255,.14)",color:"#fff",border:0,borderRadius:99,width:38,height:38,fontSize:18,cursor:"pointer"}}>✕</button></div>
   <p style={{opacity:.65,fontSize:13}}>أرقام مجمعة ومجهولة من يوم تفعيل العدّاد. لا تُحفظ أسماء أو حسابات أو عناوين IP عندنا.</p>
   {!d?<p>جارٍ التحميل…</p>:<>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginTop:16}}>
     {[["إجمالي الزيارات",d.visits],["زوار جدد",d.uniques],["زيارات اليوم",d.day]].map(([l,v])=><div key={l} style={{background:"rgba(255,255,255,.09)",borderRadius:18,padding:16,textAlign:"center"}}><div style={{fontSize:30,fontWeight:800,color:"#e8c766"}}>{fmt(v)}</div><div style={{fontSize:12,opacity:.75}}>{l}</div></div>)}
    </div>
    <Bars title="الدول" rows={d.countries}/><Bars title="المدن" rows={d.cities}/><Bars title="من وين جاؤوا" rows={d.refs}/>
   </>}
  </div></div>;
}
