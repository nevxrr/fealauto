import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";

const dataDir = process.env.DATA_DIR || path.resolve("data");
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(path.join(dataDir, "uploads"), { recursive: true });

export const db = new Database(path.join(dataDir, "feal.db"));
db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL,
  name TEXT NOT NULL,
  login TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  workshop_id INTEGER,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workshops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  area TEXT NOT NULL,
  services TEXT NOT NULL,
  phone TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cars (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  year INTEGER NOT NULL,
  plate TEXT,
  vin TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  car_id INTEGER,
  workshop_id INTEGER,
  master_id INTEGER,
  status TEXT NOT NULL,
  title TEXT NOT NULL,
  symptoms TEXT NOT NULL,
  category TEXT,
  probable_cause TEXT,
  node TEXT,
  urgency TEXT,
  price_min INTEGER,
  price_max INTEGER,
  ai_summary TEXT,
  diagnosis TEXT,
  estimate_note TEXT,
  estimate_total INTEGER,
  report TEXT,
  payment_status TEXT NOT NULL DEFAULT 'none',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS extras (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  price INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  actor TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

const now = () => new Date().toISOString();

function ensureUser({ role, name, login, phone, password, workshopId = null }) {
  const existing = db.prepare("SELECT id FROM users WHERE login = ?").get(login);
  if (existing) return existing.id;
  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    "INSERT INTO users (role, name, login, phone, password_hash, workshop_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(role, name, login, phone, hash, workshopId, now());
  return Number(result.lastInsertRowid);
}

export function seed() {
  const workshopCount = db.prepare("SELECT COUNT(*) AS n FROM workshops").get().n;
  if (workshopCount === 0) {
    const insert = db.prepare("INSERT INTO workshops (name, area, services, phone) VALUES (?, ?, ?, ?)");
    insert.run("FEAL Север", "Северный район", "Диагностика, подвеска, тормоза", "+7 495 100-10-01");
    insert.run("Мотор на Садовой", "Центр", "ТО, тормоза, двигатель", "+7 495 100-10-02");
    insert.run("Гараж 12", "Южный район", "Электрика, климат, диагностика", "+7 495 100-10-03");
  }
  const workshops = db.prepare("SELECT id, name FROM workshops ORDER BY id").all();
  ensureUser({ role: "client", name: "Иван Клиентов", login: "demo", phone: "+7 900 000-00-01", password: "demo123" });
  ensureUser({ role: "master", name: "Сергей Мастеров", login: "master", phone: "+7 900 000-00-02", password: "master123", workshopId: workshops[0].id });
  ensureUser({ role: "operator", name: "Оператор FEAL", login: "operator", phone: "+7 900 000-00-03", password: "operator123" });

  const client = db.prepare("SELECT id FROM users WHERE login = 'demo'").get();
  const carCount = db.prepare("SELECT COUNT(*) AS n FROM cars WHERE user_id = ?").get(client.id).n;
  if (carCount === 0) {
    db.prepare("INSERT INTO cars (user_id, brand, model, year, plate, vin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
      client.id, "Kia", "Rio", 2016, "А123ВС777", "", now()
    );
  }
}

export function uploadsDir() {
  return path.join(dataDir, "uploads");
}
