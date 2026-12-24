import express from "express";
import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const dataDir = path.resolve(process.env.DATA_DIR || path.join(root, "data"));
fs.mkdirSync(dataDir, {recursive:true});
const db = new Database(path.join(dataDir, "progress.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
CREATE TABLE IF NOT EXISTS entries (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'place',
 type TEXT NOT NULL DEFAULT '', district TEXT NOT NULL DEFAULT '', area TEXT NOT NULL DEFAULT '',
 x REAL, y REAL, description TEXT NOT NULL DEFAULT '', screenshot TEXT,
 completion INTEGER NOT NULL DEFAULT 0, edition TEXT, entry_group TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL DEFAULT 'location', raw TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS progress (
 entry_id TEXT PRIMARY KEY, done INTEGER NOT NULL DEFAULT 0,
 note TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(entry_id) REFERENCES entries(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);
if (process.env.AUTO_SYNC !== "false" && db.prepare("SELECT COUNT(*) n FROM entries").get().n === 0) {
  console.log("No local dataset found; attempting first-run data sync...");
  const result = spawnSync("node", [path.join(root,"scripts/sync-data.js")], {cwd:root, stdio:"inherit", env:process.env});
  if (result.status !== 0) console.warn("Initial data sync failed. Start the app and retry from Settings > Refresh map data.");
}
const app = express();
app.use(express.json({limit:"10mb"}));
const categoriesPath = path.join(dataDir,"categories.json");
const districtsPath = path.join(dataDir,"districts.json");
const labelsPath = path.join(dataDir,"labels.json");
const readJson = p => { try { return JSON.parse(fs.readFileSync(p,"utf8")); } catch { return []; } };
const selectEntries = db.prepare(`SELECT e.*, COALESCE(p.done,0) AS done, COALESCE(p.note,'') AS note,
p.updated_at AS updated_at FROM entries e LEFT JOIN progress p ON p.entry_id=e.id`);
app.get("/api/health",(req,res)=>res.json({ok:true,entries:db.prepare("SELECT COUNT(*) n FROM entries").get().n}));
app.get("/api/meta",(req,res)=>res.json({
 metadata:Object.fromEntries(db.prepare("SELECT key,value FROM metadata").all().map(x=>[x.key,x.value])),
 categories:readJson(categoriesPath), districts:readJson(districtsPath), labels:readJson(labelsPath)
}));
app.get("/api/summary",(req,res)=>{
 const totals=db.prepare(`SELECT COUNT(*) total,
 SUM(CASE WHEN COALESCE(p.done,0)=1 THEN 1 ELSE 0 END) done,
 SUM(CASE WHEN e.completion=1 THEN 1 ELSE 0 END) official_total,
 SUM(CASE WHEN e.completion=1 AND COALESCE(p.done,0)=1 THEN 1 ELSE 0 END) official_done
 FROM entries e LEFT JOIN progress p ON p.entry_id=e.id`).get();
 const regions=db.prepare(`SELECT CASE WHEN area<>'' THEN area WHEN district<>'' THEN district ELSE 'Unassigned' END region,
 COUNT(*) total,SUM(CASE WHEN done=1 THEN 1 ELSE 0 END) done,
 SUM(CASE WHEN completion=1 THEN 1 ELSE 0 END) official_total,
 SUM(CASE WHEN completion=1 AND done=1 THEN 1 ELSE 0 END) official_done
 FROM (SELECT e.*,COALESCE(p.done,0) done FROM entries e LEFT JOIN progress p ON p.entry_id=e.id)
 GROUP BY region ORDER BY region`).all();
 const kinds=db.prepare(`SELECT e.kind,COUNT(*) total,SUM(CASE WHEN COALESCE(p.done,0)=1 THEN 1 ELSE 0 END) done,
 SUM(e.completion) official_total,SUM(CASE WHEN e.completion=1 AND COALESCE(p.done,0)=1 THEN 1 ELSE 0 END) official_done
 FROM entries e LEFT JOIN progress p ON p.entry_id=e.id GROUP BY e.kind ORDER BY e.kind`).all();
 const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
 res.json({...totals,all_percent:pct(totals.done,totals.total),official_percent:pct(totals.official_done,totals.official_total),regions:regions.map(r=>({...r,percent:pct(r.done,r.total),official_percent:pct(r.official_done,r.official_total)})),kinds});
});
app.get("/api/entries",(req,res)=>{
 const {region="Vice Beach",kind="all",q="",status="all",scope="all",source="all"}=req.query;
 let rows=selectEntries.all();
 rows=rows.filter(x=>{
   const r=(x.area||x.district||"Unassigned");
   if(region!=="All Leonida" && region!=="all" && r!==region && x.district!==region && x.area!==region) return false;
   if(kind!=="all" && x.kind!==kind) return false;
   if(scope==="official" && !x.completion) return false;
   if(scope==="optional" && x.completion) return false;
   if(status==="open" && x.done) return false;
   if(status==="done" && !x.done) return false;
   if(source!=="all" && x.source!==source) return false;
   if(q){const hay=[x.name,x.type,x.kind,x.district,x.area,x.description].join(" ").toLowerCase();if(!hay.includes(q.toLowerCase()))return false;}
   return true;
 });
 res.json(rows);
});
app.get("/api/entry/:id",(req,res)=>{
 const row=selectEntries.get(req.params.id); if(!row)return res.status(404).json({error:"Not found"});res.json(row);
});
app.put("/api/progress/:id",(req,res)=>{
 const exists=db.prepare("SELECT id FROM entries WHERE id=?").get(req.params.id);
 if(!exists)return res.status(404).json({error:"Entry not found"});
 db.prepare(`INSERT INTO progress(entry_id,done,note,updated_at) VALUES(?,?,?,CURRENT_TIMESTAMP)
 ON CONFLICT(entry_id) DO UPDATE SET done=excluded.done,note=excluded.note,updated_at=CURRENT_TIMESTAMP`)
 .run(req.params.id,req.body.done?1:0,String(req.body.note||""));
 res.json({ok:true});
});
app.post("/api/progress/import",(req,res)=>{
 const rows=Array.isArray(req.body)?req.body:req.body.items;
 if(!Array.isArray(rows))return res.status(400).json({error:"Expected an array of progress records"});
 const save=db.prepare(`INSERT INTO progress(entry_id,done,note,updated_at) SELECT id,?,?,CURRENT_TIMESTAMP FROM entries WHERE id=?
 ON CONFLICT(entry_id) DO UPDATE SET done=excluded.done,note=excluded.note,updated_at=CURRENT_TIMESTAMP`);
 const tx=db.transaction(items=>{let count=0;for(const x of items){if(x?.id)count+=save.run(x.done?1:0,String(x.note||""),String(x.id)).changes;}return count;});
 res.json({ok:true,imported:tx(rows)});
});
app.get("/api/progress/export",(req,res)=>{
 const rows=db.prepare(`SELECT e.id,e.name,e.kind,e.completion,COALESCE(p.done,0) done,COALESCE(p.note,'') note,p.updated_at
 FROM entries e LEFT JOIN progress p ON p.entry_id=e.id ORDER BY e.area,e.district,e.name`).all();
 res.setHeader("Content-Disposition",`attachment; filename="leonida-progress-${new Date().toISOString().slice(0,10)}.json"`);
 res.json({format:"leonida-100-progress-v1",exported_at:new Date().toISOString(),items:rows});
});
app.post("/api/sync",(req,res)=>{
 const result=spawnSync("node",[path.join(root,"scripts/sync-data.js")],{cwd:root,encoding:"utf8",env:process.env});
 if(result.status!==0)return res.status(502).json({error:(result.stderr||result.stdout||"Data sync failed").slice(-2000)});
 res.json({ok:true,output:result.stdout});
});
app.use(express.static(path.join(root,"dist")));
app.get("*",(req,res)=>res.sendFile(path.join(root,"dist","index.html")));
const port=Number(process.env.PORT||3001);
app.listen(port,"0.0.0.0",()=>console.log(`Leonida 100% listening on ${port}`));
