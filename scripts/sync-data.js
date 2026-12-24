import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const BASE = "https://gta6.fbritoferreira.com";
const DATA_DIR = path.resolve(process.env.DATA_DIR || "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, "progress.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS entries (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'place',
 type TEXT NOT NULL DEFAULT '', district TEXT NOT NULL DEFAULT '', area TEXT NOT NULL DEFAULT '',
 x REAL, y REAL, description TEXT NOT NULL DEFAULT '', screenshot TEXT,
 completion INTEGER NOT NULL DEFAULT 0, edition TEXT, entry_group TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL, raw TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS progress (
 entry_id TEXT PRIMARY KEY, done INTEGER NOT NULL DEFAULT 0,
 note TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(entry_id) REFERENCES entries(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);
async function fetchJson(file) {
  const url = `${BASE}/data/${file}.json`;
  const response = await fetch(url, { headers: { "user-agent": "Leonida100-personal-tracker/1.0" } });
  if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
  return response.json();
}
const [locations, places, categories, districts, labels] = await Promise.all([
  fetchJson("locations"), fetchJson("places"), fetchJson("categories"),
  fetchJson("districts").catch(() => []), fetchJson("labels").catch(() => [])
]);
const categoryMap = new Map((Array.isArray(categories) ? categories : Object.values(categories)).map(c => [c.kind || c.id || c.key, c]));
const all = [
  ...locations.map(x => ({...x, _source:"location"})),
  ...places.map(x => ({...x, _source:"place"}))
];
const upsert = db.prepare(`INSERT INTO entries
(id,name,kind,type,district,area,x,y,description,screenshot,completion,edition,entry_group,source,raw)
VALUES (@id,@name,@kind,@type,@district,@area,@x,@y,@description,@screenshot,@completion,@edition,@entry_group,@source,@raw)
ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,type=excluded.type,
district=excluded.district,area=excluded.area,x=excluded.x,y=excluded.y,
description=excluded.description,screenshot=excluded.screenshot,completion=excluded.completion,
edition=excluded.edition,entry_group=excluded.entry_group,source=excluded.source,raw=excluded.raw`);
const tx = db.transaction(rows => {
  const incoming = new Set(rows.map(x => String(x.id)));
  for (const row of rows) {
    const id = String(row.id || `${row._source}-${row.name}`);
    const kind = row.kind || (row._source === "place" ? "place" : "other");
    const cat = categoryMap.get(kind) || {};
    upsert.run({
      id, name: row.name || row.type || id, kind, type: row.type || cat.name || kind,
      district: row.district || "", area: row.area || row.region || "",
      x: Number.isFinite(Number(row.x)) ? Number(row.x) : null,
      y: Number.isFinite(Number(row.y)) ? Number(row.y) : null,
      description: row.description || row.real_life || "",
      screenshot: row.screenshot || null,
      completion: cat.completion === true ? 1 : 0,
      edition: row.edition || null, entry_group: cat.group || "",
      source: row._source, raw: JSON.stringify(row)
    });
  }
  // Keep progress history; remove source records no longer in upstream data.
  const current = db.prepare("SELECT id FROM entries").all().map(x => x.id);
  const remove = db.prepare("DELETE FROM entries WHERE id=?");
  for (const id of current) if (!incoming.has(id)) remove.run(id);
});
tx(all);
const setMeta = db.prepare("INSERT INTO metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
setMeta.run("source", BASE);
setMeta.run("synced_at", new Date().toISOString());
setMeta.run("source_license", "CC BY 4.0");
setMeta.run("locations_count", String(locations.length));
setMeta.run("places_count", String(places.length));
fs.writeFileSync(path.join(DATA_DIR, "categories.json"), JSON.stringify(categories, null, 2));
fs.writeFileSync(path.join(DATA_DIR, "districts.json"), JSON.stringify(districts, null, 2));
fs.writeFileSync(path.join(DATA_DIR, "labels.json"), JSON.stringify(labels, null, 2));
console.log(`Synced ${locations.length} locations + ${places.length} named places; ${categories.length} categories.`);
console.log("Existing completion progress has been retained.");
