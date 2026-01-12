const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");

const app = express();
app.use(cors());
app.use(express.json());

const APPROVERS = {
  minLevel: 75,
  allowedNames: ["LeaderName", "CoLeaderName"]
};

const db = new Database("chain.db");

db.prepare(`
CREATE TABLE IF NOT EXISTS players (
  user_id INTEGER PRIMARY KEY,
  name TEXT,
  level INTEGER,
  energy INTEGER,
  usable_energy INTEGER,
  hits INTEGER,
  last_update INTEGER
)`).run();

db.prepare(`
CREATE TABLE IF NOT EXISTS dumps (
  user_id INTEGER PRIMARY KEY,
  name TEXT,
  hits INTEGER,
  status TEXT,
  expires INTEGER
)`).run();

function usableEnergy(e) {
  return Math.floor(e / 25) * 25;
}

function canApprove(p) {
  return p.level >= APPROVERS.minLevel ||
         APPROVERS.allowedNames.includes(p.name);
}

app.post("/login", (req, res) => {
  const p = req.body;
  const ue = usableEnergy(p.energy);

  db.prepare(`
    INSERT OR REPLACE INTO players
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    p.user_id,
    p.name,
    p.level,
    p.energy,
    ue,
    ue / 25,
    Date.now()
  );

  res.json({ success: true });
});

app.post("/logout", (req, res) => {
  db.prepare("DELETE FROM players WHERE user_id=?")
    .run(req.body.user_id);

  db.prepare("DELETE FROM dumps WHERE user_id=?")
    .run(req.body.user_id);

  res.json({ success: true });
});

app.post("/dump/request", (req, res) => {
  const p = db.prepare("SELECT * FROM players WHERE user_id=?")
    .get(req.body.user_id);

  if (!p) return res.status(400).json({ error: "Not logged in" });

  db.prepare(`
    INSERT OR REPLACE INTO dumps
    VALUES (?, ?, ?, ?, ?)
  `).run(
    p.user_id,
    p.name,
    p.hits,
    "pending",
    Date.now() + 10 * 60000
  );

  res.json({ success: true });
});

app.post("/dump/decision", (req, res) => {
  const { approver, target_id, approve } = req.body;
  if (!canApprove(approver)) return res.sendStatus(403);

  db.prepare(`
    UPDATE dumps SET status=?
    WHERE user_id=?
  `).run(approve ? "approved" : "denied", target_id);

  res.json({ success: true });
});

app.get("/status", (req, res) => {
  db.prepare("DELETE FROM dumps WHERE expires < ?")
    .run(Date.now());

  const players = db.prepare("SELECT * FROM players").all();
  const dumps = db.prepare("SELECT * FROM dumps").all();

  res.json({
    players,
    dumps,
    totalHits: players.reduce((s, p) => s + p.hits, 0)
  });
});

app.listen(3000, () =>
  console.log("Server running on http://localhost:3000")
);
