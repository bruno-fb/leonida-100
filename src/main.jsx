import React,{useCallback,useEffect,useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";

const API="/api", MAP="https://gta6.fbritoferreira.com";
const safe=(s="")=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=s=>String(s||"").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
function App(){
 const [meta,setMeta]=useState({categories:[],districts:[],labels:[],metadata:{}});
 const [summary,setSummary]=useState({regions:[],kinds:[],total:0,done:0,official_total:0,official_done:0,all_percent:0,official_percent:0});
 const [entries,setEntries]=useState([]),[region,setRegion]=useState("Vice Beach"),[kind,setKind]=useState("all");
 const [scope,setScope]=useState("all"),[status,setStatus]=useState("all"),[source,setSource]=useState("all"),[query,setQuery]=useState("");
 const [selected,setSelected]=useState(null),[style,setStyle]=useState("night"),[showFilters,setShowFilters]=useState(true);
 const [loading,setLoading]=useState(true),[syncing,setSyncing]=useState(false),[error,setError]=useState("");
 const mapRef=useRef(null),markersRef=useRef(null),districtsRef=useRef(null),mapReady=useRef(false);
 const refreshMeta=useCallback(async()=>{const [m,s]=await Promise.all([fetch(`${API}/meta`).then(r=>r.json()),fetch(`${API}/summary`).then(r=>r.json())]);setMeta(m);setSummary(s);},[]);
 const loadEntries=useCallback(async()=>{
  setLoading(true);setError("");
  try{const p=new URLSearchParams({region,kind,scope,status,source,q:query});const r=await fetch(`${API}/entries?${p}`);if(!r.ok)throw Error("Unable to load entries");setEntries(await r.json());}
  catch(e){setError(e.message);setEntries([]);}finally{setLoading(false);}
 },[region,kind,scope,status,source,query]);
 useEffect(()=>{refreshMeta().catch(()=>{});},[refreshMeta]);
 useEffect(()=>{loadEntries();},[loadEntries]);
 useEffect(()=>{
  const map=L.map("map",{crs:L.CRS.Simple,minZoom:-2,maxZoom:7,zoomControl:true,attributionControl:true,preferCanvas:true});
  L.tileLayer(`${MAP}/tiles/${style}/{z}/{z},{y},{x}.webp`,{tileSize:256,minZoom:-2,maxNativeZoom:5,maxZoom:7,noWrap:true,attribution:'Map data © <a href="https://github.com/fbritoferreira/gta6" target="_blank">Open GTA 6 Map</a> · CC BY 4.0'}).addTo(map);
  map.setView([-512,512],1);mapRef.current=map;markersRef.current=L.layerGroup().addTo(map);districtsRef.current=L.layerGroup().addTo(map);mapReady.current=true;
  return()=>{map.remove();mapReady.current=false;};
 },[style]);
 useEffect(()=>{
  if(!mapReady.current||!markersRef.current)return;
  markersRef.current.clearLayers();
  for(const e of entries){if(e.x==null||e.y==null)continue;
   const color=e.done?"#6fd6a9":e.completion?"#f3c46b":"#83a9d5";
   const marker=L.circleMarker([-e.y,e.x],{radius:e.done?5:6,color,fillColor:color,fillOpacity:.92,weight:1.5});
   marker.bindTooltip(safe(e.name),{direction:"top",offset:[0,-5]});
   marker.on("click",()=>setSelected(e));marker.addTo(markersRef.current);
  }
 },[entries,style]);
 useEffect(()=>{
  if(!mapReady.current||!districtsRef.current)return;
  districtsRef.current.clearLayers();
  const raw=meta.districts;
  const list=Array.isArray(raw)?raw:Object.values(raw||{});
  const match=list.filter(d=>(d.name||d.district||d.id)===region);
  for(const d of match){const coords=d.coordinates||d.geometry?.coordinates||d.points;if(!coords)continue;
   try{const rings=Array.isArray(coords[0]?.[0])?coords[0]:coords;const latlng=rings.map(r=>r.map(p=>[-p[1],p[0]]));L.polygon(latlng,{color:"#79d7b4",weight:2,fillOpacity:.07,dashArray:"5 5"}).addTo(districtsRef.current);}catch{}
  }
 },[meta,region,style]);
 const changeDone=async(e,done)=>{const r=await fetch(`${API}/progress/${encodeURIComponent(e.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({done,note:e.note||""})});if(!r.ok){setError("Could not save progress");return;}await Promise.all([loadEntries(),refreshMeta()]);if(selected?.id===e.id)setSelected({...e,done});};
 const regionNames=useMemo(()=>{const names=[...new Set((summary.regions||[]).map(x=>x.region).filter(x=>x!=="Unassigned"))];return ["Vice Beach",...names.filter(x=>x!=="Vice Beach").sort()];},[summary.regions]);
 const currentRegion=summary.regions?.find(x=>x.region===region);
 const doSync=async()=>{setSyncing(true);setError("");try{const r=await fetch(`${API}/sync`,{method:"POST"});const d=await r.json();if(!r.ok)throw Error(d.error||"Sync failed");await refreshMeta();await loadEntries();}catch(e){setError(e.message);}finally{setSyncing(false);}};
 const exportData=()=>window.location.href=`${API}/progress/export`;
 const importData=async file=>{try{const data=JSON.parse(await file.text());const r=await fetch(`${API}/progress/import`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data.items||data)});if(!r.ok)throw Error("Import failed");await refreshMeta();await loadEntries();alert("Progress restored.");}catch(e){alert(e.message);}};
 const catList=Array.isArray(meta.categories)?meta.categories:Object.values(meta.categories||{});
 return <div className="app">
  <header className="topbar"><div className="brand"><div className="brand-mark">L</div><div><div className="kicker">LEONIDA FIELD OPERATIONS</div><h1>GTA VI <span>100%</span></h1></div></div>
   <div className="top-actions"><div className="global-progress"><div className="progress-line"><span>OFFICIAL COMPLETION</span><b>{summary.official_percent||0}%</b></div><div className="track"><i style={{width:`${summary.official_percent||0}%`}}/></div><small>{summary.official_done||0} / {summary.official_total||0} requirements</small></div>
   <button className="icon-button" title="Refresh map data" onClick={doSync} disabled={syncing}>{syncing?"↻":"⟳"}</button></div>
  </header>
  <div className="layout">
   <aside className="sidebar">
    <section className="side-section"><div className="side-heading">REGIONAL PROGRESS <span>{summary.all_percent||0}% overall</span></div>
     <button className={`region-row ${region==="All Leonida"?"active":""}`} onClick={()=>setRegion("All Leonida")}><span>All Leonida</span><b>{summary.done||0}/{summary.total||0}</b></button>
     {regionNames.map(name=>{const r=summary.regions?.find(x=>x.region===name);return <button key={name} className={`region-row ${region===name?"active":""}`} onClick={()=>setRegion(name)}><span>{name}</span><b>{r?`${r.done}/${r.total}`:"0/0"}</b></button>;})}
    </section>
    <section className="side-section"><div className="side-heading">TRACKING SCOPE</div>
     <div className="segmented"><button className={scope==="all"?"on":""} onClick={()=>setScope("all")}>Everything</button><button className={scope==="official"?"on":""} onClick={()=>setScope("official")}>100% required</button><button className={scope==="optional"?"on":""} onClick={()=>setScope("optional")}>Optional</button></div>
     <div className="side-heading spaced">CATEGORIES</div>
     <button className={`category-row ${kind==="all"?"chosen":""}`} onClick={()=>setKind("all")}><span>◈ All categories</span><small>{summary.total||0}</small></button>
     {(summary.kinds||[]).map(k=><button key={k.kind} className={`category-row ${kind===k.kind?"chosen":""}`} onClick={()=>setKind(k.kind)}><span><i className={k.official_total>0?"dot official":"dot optional"}/>{fmt(k.kind)}</span><small>{k.done}/{k.total}</small></button>)}
    </section>
    <section className="side-section"><div className="side-heading">DATA & BACKUP</div><button className="utility" onClick={exportData}>↓ Export progress backup</button><label className="utility upload">↑ Import progress backup<input type="file" accept="application/json" onChange={e=>e.target.files?.[0]&&importData(e.target.files[0])}/></label><button className="utility" onClick={doSync} disabled={syncing}>{syncing?"Syncing source…":"⟳ Refresh community map data"}</button></section>
    <div className="sidebar-foot">Map data from <a href="https://github.com/fbritoferreira/gta6" target="_blank" rel="noreferrer">Open GTA 6 Map</a>, CC BY 4.0.<br/>Unofficial fan-made tracker.</div>
   </aside>
   <main className="workspace">
    <div className="region-header"><div><div className="kicker">CURRENT OPERATION AREA</div><h2>{region}</h2><p>{currentRegion?`${currentRegion.done} of ${currentRegion.total} entries completed`:"Explore the full Leonida map"}</p></div>
     <div className="region-stats"><div><b>{currentRegion?.percent||0}%</b><small>ALL TRACKED</small></div><div><b>{currentRegion?.official_percent||0}%</b><small>OFFICIAL 100%</small></div></div>
    </div>
    <div className="map-toolbar"><div className="search-wrap"><span>⌕</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search locations, activities, districts…"/></div>
     <select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All progress</option><option value="open">Not completed</option><option value="done">Completed</option></select>
     <select value={source} onChange={e=>setSource(e.target.value)}><option value="all">All entries</option><option value="location">Activities & collectibles</option><option value="place">Named places</option></select>
     <button className="style-toggle" onClick={()=>setStyle(s=>s==="night"?"day":"night")}>{style==="night"?"☼ Day map":"☾ Night map"}</button>
    </div>
    <div className="map-frame"><div id="map"/><div className="map-legend"><span><i className="dot official"/> Official 100%</span><span><i className="dot optional"/> Optional</span><span><i className="dot completed"/> Completed</span></div><div className="map-attribution">Map tiles & data © Open GTA 6 Map · CC BY 4.0</div></div>
    {error&&<div className="error">{error}</div>}
    <div className="list-toolbar"><div><h3>Area checklist</h3><p>{entries.length} entries match your filters{loading?" · updating":""}</p></div><button onClick={()=>setShowFilters(x=>!x)}>{showFilters?"Hide filters":"Show filters"} ▾</button></div>
    {showFilters&&<div className="filter-pills"><span>Legend:</span><span><i className="dot official"/> Counts toward in-game 100%</span><span><i className="dot optional"/> Extra discovery</span><span><i className="dot completed"/> Marked complete</span></div>}
    <div className="entries">{entries.map(e=><article key={e.id} className={`entry ${e.done?"is-done":""} ${selected?.id===e.id?"is-selected":""}`} onClick={()=>setSelected(e)}>
      <input type="checkbox" checked={!!e.done} onClick={ev=>ev.stopPropagation()} onChange={ev=>changeDone(e,ev.target.checked)}/>
      <div className="entry-copy"><div className="entry-title">{e.name}<span className={e.completion?"tag official-tag":"tag optional-tag"}>{e.completion?"100% requirement":"Optional"}</span></div><div className="entry-meta">{fmt(e.kind)}{e.district?` · ${e.district}`:""}{e.area&&e.area!==e.district?` · ${e.area}`:""}</div></div>
      <span className="entry-source">{e.source==="place"?"PLACE":"ACTIVITY"}</span><button className="more" onClick={ev=>{ev.stopPropagation();setSelected(e)}}>Details ↗</button>
     </article>)}</div>
    {!loading&&entries.length===0&&<div className="empty"><b>No entries found</b><p>Try another region or clear some filters. If this is a fresh install, refresh the community map data.</p></div>}
   </main>
  </div>
  {selected&&<div className="drawer-backdrop" onClick={()=>setSelected(null)}><aside className="detail-drawer" onClick={e=>e.stopPropagation()}>
    <div className="drawer-top"><div><div className="kicker">LOCATION INTEL</div><h2>{selected.name}</h2></div><button className="icon-button" onClick={()=>setSelected(null)}>×</button></div>
    <div className="drawer-tags"><span className={selected.completion?"tag official-tag":"tag optional-tag"}>{selected.completion?"Official 100% requirement":"Optional discovery"}</span><span className="tag neutral-tag">{fmt(selected.kind)}</span></div>
    {selected.screenshot&&<img className="location-image" src={`${MAP}/${selected.screenshot}`} onError={e=>e.currentTarget.style.display="none"} alt={selected.name}/>}
    <div className="detail-facts"><div><small>District</small><b>{selected.district||"Not specified"}</b></div><div><small>Area</small><b>{selected.area||"Not specified"}</b></div><div><small>Entry type</small><b>{selected.source==="place"?"Named place":"Map location"}</b></div></div>
    {selected.description&&<div className="description"><div className="side-heading">DESCRIPTION / NOTES</div><p>{selected.description}</p></div>}
    <label className="note-label">PERSONAL NOTES<textarea value={selected.note||""} onChange={e=>setSelected({...selected,note:e.target.value})} placeholder="Add your own route notes, tips or reminders…"/></label>
    <button className="utility" onClick={async()=>{const r=await fetch(`${API}/progress/${encodeURIComponent(selected.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({done:!!selected.done,note:selected.note||""})});if(r.ok){await Promise.all([loadEntries(),refreshMeta()]);alert("Notes saved.");}else alert("Could not save notes.");}}>Save personal notes</button>
    <button className={`complete-button ${selected.done?"completed":""}`} onClick={()=>changeDone(selected,!selected.done)}>{selected.done?"✓ Completed — mark as incomplete":"Mark as completed"}</button>
    {selected.x!=null&&<button className="utility" onClick={()=>{mapRef.current?.setView([-selected.y,selected.x],5);setSelected(null);}}>⌖ Show on map</button>}
    <small className="id-line">Source ID: {selected.id}</small>
  </aside></div>}
 </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
