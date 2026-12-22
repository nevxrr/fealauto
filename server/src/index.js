import fs from "node:fs";
import path from "node:path";

const envPath = path.resolve(".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index);
    const value = trimmed.slice(index + 1);
    if (!process.env[key]) process.env[key] = value;
  }
}
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import { db, seed, uploadsDir } from "./db.js";
import { askDispatcher } from "./ai.js";
import { PRICE_GUIDE } from "./prices.js";

seed();

const app = express();
const port = Number(process.env.PORT || 8788);
const secret = process.env.JWT_SECRET || "dev-only-change-me";
const origins = (process.env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173").split(",").map((item) => item.trim());

app.use(cors({ origin: origins, credentials: false }));
app.use(express.json({ limit: "1mb" }));

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir()),
    filename: (_req, file, cb) => {
      const safe = `${Date.now()}-${Math.random().toString(16).slice(2)}${path.extname(file.originalname || "").slice(0, 8)}`;
      cb(null, safe);
    },
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
});

function now() {
  return new Date().toISOString();
}

function publicUser(user) {
  return { id: user.id, role: user.role, name: user.name, login: user.login, phone: user.phone, workshopId: user.workshop_id };
}

function sign(user) {
  return jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn: "14d" });
}

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    const payload = jwt.verify(token, secret);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(payload.id);
    if (!user) return res.status(401).json({ error: "Нужно войти" });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Нужно войти" });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: "Недостаточно прав" });
    next();
  };
}

function addEvent(requestId, actor, text) {
  db.prepare("INSERT INTO events (request_id, actor, text, created_at) VALUES (?, ?, ?, ?)").run(requestId, actor, text, now());
}

function canSee(user, request) {
  if (!request) return false;
  if (user.role === "operator") return true;
  if (user.role === "client") return request.user_id === user.id;
  if (user.role === "master") return request.master_id === user.id || request.workshop_id === user.workshop_id || request.status === "submitted";
  return false;
}

function requestBundle(id) {
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  if (!request) return null;
  const car = request.car_id ? db.prepare("SELECT * FROM cars WHERE id = ?").get(request.car_id) : null;
  const workshop = request.workshop_id ? db.prepare("SELECT * FROM workshops WHERE id = ?").get(request.workshop_id) : null;
  const client = db.prepare("SELECT id, name, phone, login FROM users WHERE id = ?").get(request.user_id);
  return {
    ...request,
    car,
    workshop,
    client,
    extras: db.prepare("SELECT * FROM extras WHERE request_id = ? ORDER BY id").all(id),
    events: db.prepare("SELECT * FROM events WHERE request_id = ? ORDER BY id").all(id),
    media: db.prepare("SELECT id, kind, original_name, created_at FROM media WHERE request_id = ? ORDER BY id").all(id),
    messages: db.prepare("SELECT id, role, body, created_at FROM messages WHERE request_id = ? ORDER BY id").all(id),
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "feal-repair" });
});

app.get("/api/prices", (_req, res) => {
  res.json(PRICE_GUIDE);
});

app.post("/api/auth/register", (req, res) => {
  const name = String(req.body?.name || "").trim();
  const login = String(req.body?.login || "").trim().toLowerCase();
  const phone = String(req.body?.phone || "").trim();
  const password = String(req.body?.password || "");
  if (name.length < 2 || /\d/.test(name)) return res.status(400).json({ error: "Укажите имя без цифр" });
  if (!/^[a-z0-9._-]{3,32}$/.test(login)) return res.status(400).json({ error: "Логин: 3–32 символа, латиница или цифры" });
  if (phone.replace(/\D/g, "").length < 10) return res.status(400).json({ error: "Укажите телефон" });
  if (password.length < 6) return res.status(400).json({ error: "Пароль не короче 6 символов" });
  if (db.prepare("SELECT id FROM users WHERE login = ?").get(login)) return res.status(409).json({ error: "Такой логин уже занят" });
  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    "INSERT INTO users (role, name, login, phone, password_hash, workshop_id, created_at) VALUES ('client', ?, ?, ?, ?, NULL, ?)"
  ).run(name, login, phone, hash, now());
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(result.lastInsertRowid));
  res.json({ token: sign(user), user: publicUser(user) });
});

app.post("/api/auth/login", (req, res) => {
  const login = String(req.body?.login || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const user = db.prepare("SELECT * FROM users WHERE login = ?").get(login);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) return res.status(401).json({ error: "Неверный логин или пароль" });
  res.json({ token: sign(user), user: publicUser(user) });
});

app.get("/api/me", auth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.get("/api/workshops", auth, (_req, res) => {
  res.json(db.prepare("SELECT * FROM workshops ORDER BY id").all());
});

db.exec(`CREATE TABLE IF NOT EXISTS car_details (
  car_id INTEGER PRIMARY KEY REFERENCES cars(id) ON DELETE CASCADE,
  mileage INTEGER, targets TEXT, notes TEXT, photo BLOB, mime TEXT, revision INTEGER DEFAULT 0
)`);

const carQuery = `SELECT c.*, d.mileage, d.targets, d.notes, d.revision
  FROM cars c LEFT JOIN car_details d ON c.id = d.car_id WHERE c.user_id = ?`;
const validKm = value => Number.isSafeInteger(value) && value >= 0 && value <= 99999999;
function readCar(row) {
  return { ...row, notes: JSON.parse(row.notes || "[]"), targets: JSON.parse(row.targets || "{}") };
}

const vinPattern = /^[A-HJ-NPR-Z0-9]{17}$/;

function readFavoritVehicle(xml) {
  const row = xml.match(/<row\b[^>]*>[\s\S]*?<\/row>/)?.[0];
  if (!row) return {};
  const attribute = (tag, name) => (tag?.match(new RegExp('\\s' + name + '="([^"]*)"'))?.[1] || "")
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, code) => String.fromCodePoint(Number("0" + code)))
    .replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&amp;", "&").trim();
  const header = row.split(">")[0];
  const values = {};
  for (const [tag] of row.matchAll(/<attribute\b[^>]*>/g)) {
    values[attribute(tag, "key")] = attribute(tag, "value");
  }
  const year = [values.manufactured, values.date].map(value => value?.match(/\b(?:19|20)\d{2}$/)?.[0])
    .find(value => value >= 1970 && value <= 2027);
  return { brand: attribute(header, "brand"), model: attribute(header, "name"), year };
}

app.post("/api/cars/vin", auth, requireRole("client"), async (req, res) => {
  const vin = String(req.body?.vin || "").trim().toUpperCase();
  if (!vinPattern.test(vin)) return res.status(400).json({ error: "Проверьте VIN" });
  const { FAVORIT_USER_ID: id, FAVORIT_USER_HASH: hash } = process.env;
  const unavailable = () => res.status(503).json({ error: "Каталог временно недоступен" });
  if (!id || !hash) return unavailable();
  try {
    const response = await fetch("https://lk.favorit-parts.ru/rest/vehicles/?ft=findByVIN&vin=" + vin, {
      headers: { Cookie: `user_id=${id}; user_hash=${hash}`, "User-Agent": "Mozilla/5.0" },
      redirect: "error", signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return unavailable();
    const xml = await response.text();
    if (!xml.includes("<FindVehicleByVIN")) return unavailable();
    res.json(readFavoritVehicle(xml));
  } catch {
    unavailable();
  }
});

app.get("/api/cars", auth, (req, res) => {
  res.json(db.prepare(carQuery + " ORDER BY c.id DESC").all(req.user.id).map(readCar));
});

const photoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });
app.post("/api/cars/:id/details", auth, requireRole("client"), photoUpload.single("photo"), (req, res) => {
  const id = Number(req.params.id);
  const car = db.prepare(carQuery + " AND c.id = ?").get(req.user.id, id);
  if (!car) return res.status(404).json({ error: "Автомобиль не найден" });
  const { mileage, targets, notes } = req.body;
  if (mileage !== undefined && !validKm(mileage)) return res.status(400).json({ error: "Проверьте пробег" });
  if (targets !== undefined && (!targets || typeof targets !== "object" || Array.isArray(targets) ||
      Object.keys(targets).length > 20 || !Object.values(targets).every(validKm))) {
    return res.status(400).json({ error: "Проверьте пробег замены" });
  }
  if (notes !== undefined && (!Array.isArray(notes) || notes.length > 100 ||
      notes.some(note => typeof note !== "string" || note.length > 2000))) {
    return res.status(400).json({ error: "Проверьте список рекомендаций" });
  }
  if (req.file && !["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
    return res.status(400).json({ error: "Выберите JPG, PNG или WebP" });
  }
  db.prepare(`INSERT INTO car_details (car_id, mileage, targets, notes, photo, mime, revision)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(car_id) DO UPDATE SET
      mileage = COALESCE(excluded.mileage, mileage), targets = COALESCE(excluded.targets, targets),
      notes = COALESCE(excluded.notes, notes), photo = COALESCE(excluded.photo, photo),
      mime = COALESCE(excluded.mime, mime), revision = revision + excluded.revision`)
    .run(id, mileage ?? null, targets ? JSON.stringify(targets) : null, notes ? JSON.stringify(notes) : null,
      req.file?.buffer ?? null, req.file?.mimetype ?? null, req.file ? 1 : 0);
  res.json(readCar(db.prepare(carQuery + " AND c.id = ?").get(req.user.id, id)));
});

app.get("/api/cars/:id/photo", auth, (req, res) => {
  const data = db.prepare(`SELECT d.photo, d.mime FROM car_details d JOIN cars c ON c.id = d.car_id
    WHERE c.user_id = ? AND c.id = ?`).get(req.user.id, Number(req.params.id));
  if (!data?.photo) return res.sendStatus(404);
  res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }).type(data.mime).send(data.photo);
});

app.post("/api/cars", auth, requireRole("client"), (req, res) => {
  const brand = String(req.body?.brand || "").trim();
  const model = String(req.body?.model || "").trim();
  const year = Number(req.body?.year);
  const plate = String(req.body?.plate || "").trim();
  const vin = String(req.body?.vin || "").trim().toUpperCase();
  if (!brand || !model || !year || year < 1970 || year > 2027) return res.status(400).json({ error: "Проверьте марку, модель и год" });
  const mileage = req.body.mileage;
  if (mileage !== undefined && !validKm(mileage)) return res.status(400).json({ error: "Проверьте пробег" });
  const id = db.transaction(() => {
    const result = db.prepare(
      "INSERT INTO cars (user_id, brand, model, year, plate, vin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(req.user.id, brand, model, year, plate, vin, now());
    if (mileage !== undefined) db.prepare("INSERT INTO car_details (car_id, mileage) VALUES (?, ?)").run(result.lastInsertRowid, mileage);
    return result.lastInsertRowid;
  })();
  res.json(readCar(db.prepare(carQuery + " AND c.id = ?").get(req.user.id, id)));
});

app.post("/api/ai/chat", auth, requireRole("client"), async (req, res) => {
  try {
    const history = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
    const clean = history
      .filter((item) => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string")
      .map((item) => ({ role: item.role, content: item.content.slice(0, 2000) }));
    if (!clean.length) return res.status(400).json({ error: "Напишите, что случилось" });
    const answer = await askDispatcher(clean);
    res.json(answer);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || "Не удалось получить ответ" });
  }
});

app.get("/api/requests", auth, (req, res) => {
  let rows;
  if (req.user.role === "client") {
    rows = db.prepare("SELECT * FROM requests WHERE user_id = ? ORDER BY id DESC").all(req.user.id);
  } else if (req.user.role === "master") {
    rows = db.prepare(
      "SELECT * FROM requests WHERE master_id = ? OR workshop_id = ? OR status = 'submitted' ORDER BY id DESC"
    ).all(req.user.id, req.user.workshop_id);
  } else {
    rows = db.prepare("SELECT * FROM requests ORDER BY id DESC").all();
  }
  res.json(rows);
});

app.post("/api/requests", auth, requireRole("client"), (req, res) => {
  const draft = req.body?.draft || {};
  const carId = Number(req.body?.carId) || null;
  if (carId) {
    const car = db.prepare("SELECT * FROM cars WHERE id = ? AND user_id = ?").get(carId, req.user.id);
    if (!car) return res.status(400).json({ error: "Автомобиль не найден" });
  }
  const symptoms = String(draft.symptoms || req.body?.symptoms || "").trim();
  if (symptoms.length < 8) return res.status(400).json({ error: "Опишите симптомы подробнее" });
  const category = PRICE_GUIDE[draft.category] ? draft.category : "other";
  const price = PRICE_GUIDE[category];
  const title = String(draft.title || "Заявка на ремонт").slice(0, 120);
  const stamp = now();
  const result = db.prepare(`
    INSERT INTO requests (
      user_id, car_id, status, title, symptoms, category, probable_cause, node, urgency,
      price_min, price_max, ai_summary, payment_status, created_at, updated_at
    ) VALUES (?, ?, 'submitted', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', ?, ?)
  `).run(
    req.user.id,
    carId,
    title,
    symptoms,
    category,
    String(draft.probableCause || ""),
    String(draft.node || ""),
    String(draft.urgency || "обычная"),
    price.min,
    price.max,
    String(draft.summary || draft.probableCause || ""),
    stamp,
    stamp
  );
  const id = Number(result.lastInsertRowid);
  addEvent(id, req.user.name, "Клиент отправил заявку");
  const transcript = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const insertMessage = db.prepare("INSERT INTO messages (request_id, user_id, role, body, created_at) VALUES (?, ?, ?, ?, ?)");
  for (const item of transcript.slice(-20)) {
    if (!item?.content) continue;
    insertMessage.run(id, req.user.id, item.role === "assistant" ? "assistant" : "user", String(item.content).slice(0, 2000), now());
  }
  res.json(requestBundle(id));
});

app.get("/api/requests/:id", auth, (req, res) => {
  const bundle = requestBundle(Number(req.params.id));
  if (!canSee(req.user, bundle)) return res.status(404).json({ error: "Заявка не найдена" });
  res.json(bundle);
});

app.post("/api/requests/:id/assign", auth, requireRole("operator"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  if (!request) return res.status(404).json({ error: "Заявка не найдена" });
  const workshopId = Number(req.body?.workshopId);
  const workshop = db.prepare("SELECT * FROM workshops WHERE id = ?").get(workshopId);
  if (!workshop) return res.status(400).json({ error: "Выберите мастерскую" });
  const master = db.prepare("SELECT * FROM users WHERE role = 'master' AND workshop_id = ?").get(workshopId);
  db.prepare("UPDATE requests SET workshop_id = ?, master_id = ?, status = 'assigned', updated_at = ? WHERE id = ?").run(
    workshopId, master?.id || null, now(), id
  );
  addEvent(id, req.user.name, `Заявка направлена в ${workshop.name}`);
  res.json(requestBundle(id));
});

app.post("/api/requests/:id/accept", auth, requireRole("master"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  if (!canSee(req.user, request)) return res.status(404).json({ error: "Заявка не найдена" });
  db.prepare("UPDATE requests SET master_id = ?, workshop_id = ?, status = 'accepted', updated_at = ? WHERE id = ?").run(
    req.user.id, req.user.workshop_id, now(), id
  );
  addEvent(id, req.user.name, "Мастер принял заявку");
  res.json(requestBundle(id));
});

app.post("/api/requests/:id/estimate", auth, requireRole("master"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  if (!request || request.master_id !== req.user.id) return res.status(404).json({ error: "Заявка не найдена" });
  const diagnosis = String(req.body?.diagnosis || "").trim();
  const note = String(req.body?.note || "").trim();
  const total = Number(req.body?.total);
  if (diagnosis.length < 8 || !total || total < 0) return res.status(400).json({ error: "Нужны диагноз и сумма сметы" });
  db.prepare(
    "UPDATE requests SET diagnosis = ?, estimate_note = ?, estimate_total = ?, status = 'estimate_pending', updated_at = ? WHERE id = ?"
  ).run(diagnosis, note, Math.round(total), now(), id);
  addEvent(id, req.user.name, "Мастер отправил смету на согласование");
  res.json(requestBundle(id));
});

app.post("/api/requests/:id/estimate/decide", auth, requireRole("client"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ? AND user_id = ?").get(id, req.user.id);
  if (!request || request.status !== "estimate_pending") return res.status(400).json({ error: "Смета сейчас не ждёт решения" });
  const approve = Boolean(req.body?.approve);
  db.prepare("UPDATE requests SET status = ?, updated_at = ? WHERE id = ?").run(approve ? "in_repair" : "estimate_rejected", now(), id);
  addEvent(id, req.user.name, approve ? "Клиент согласовал смету" : "Клиент отклонил смету");
  res.json(requestBundle(id));
});

app.post("/api/requests/:id/extras", auth, requireRole("master"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  if (!request || request.master_id !== req.user.id) return res.status(404).json({ error: "Заявка не найдена" });
  const title = String(req.body?.title || "").trim();
  const reason = String(req.body?.reason || "").trim();
  const price = Number(req.body?.price);
  if (!title || reason.length < 4 || !price) return res.status(400).json({ error: "Опишите работу, причину и цену" });
  db.prepare("INSERT INTO extras (request_id, title, reason, price, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)").run(
    id, title, reason, Math.round(price), now()
  );
  db.prepare("UPDATE requests SET status = 'extra_pending', updated_at = ? WHERE id = ?").run(now(), id);
  addEvent(id, req.user.name, `Мастер предложил допработу: ${title}`);
  res.json(requestBundle(id));
});

app.post("/api/extras/:id/decide", auth, requireRole("client"), (req, res) => {
  const extra = db.prepare("SELECT * FROM extras WHERE id = ?").get(Number(req.params.id));
  if (!extra) return res.status(404).json({ error: "Допработа не найдена" });
  const request = db.prepare("SELECT * FROM requests WHERE id = ? AND user_id = ?").get(extra.request_id, req.user.id);
  if (!request) return res.status(404).json({ error: "Заявка не найдена" });
  const approve = Boolean(req.body?.approve);
  db.prepare("UPDATE extras SET status = ? WHERE id = ?").run(approve ? "approved" : "rejected", extra.id);
  const pending = db.prepare("SELECT COUNT(*) AS n FROM extras WHERE request_id = ? AND status = 'pending'").get(request.id).n;
  if (pending === 0) db.prepare("UPDATE requests SET status = 'in_repair', updated_at = ? WHERE id = ?").run(now(), request.id);
  addEvent(request.id, req.user.name, approve ? `Клиент согласовал: ${extra.title}` : `Клиент отклонил: ${extra.title}`);
  res.json(requestBundle(request.id));
});

app.post("/api/requests/:id/report", auth, requireRole("master"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  if (!request || request.master_id !== req.user.id) return res.status(404).json({ error: "Заявка не найдена" });
  const report = String(req.body?.report || "").trim();
  if (report.length < 8) return res.status(400).json({ error: "Добавьте итоговый отчёт" });
  db.prepare("UPDATE requests SET report = ?, status = 'ready', updated_at = ? WHERE id = ?").run(report, now(), id);
  addEvent(id, req.user.name, "Мастер отправил итоговый отчёт");
  res.json(requestBundle(id));
});

app.post("/api/requests/:id/accept-result", auth, requireRole("client"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ? AND user_id = ?").get(id, req.user.id);
  if (!request || request.status !== "ready") return res.status(400).json({ error: "Отчёт ещё не готов" });
  const dispute = Boolean(req.body?.dispute);
  db.prepare("UPDATE requests SET status = ?, payment_status = ?, updated_at = ? WHERE id = ?").run(
    dispute ? "disputed" : "accepted_by_client",
    dispute ? "held" : "awaiting",
    now(),
    id
  );
  addEvent(id, req.user.name, dispute ? "Клиент открыл спор" : "Клиент принял работу");
  res.json(requestBundle(id));
});

app.post("/api/requests/:id/pay", auth, requireRole("client"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ? AND user_id = ?").get(id, req.user.id);
  if (!request || request.status !== "accepted_by_client") return res.status(400).json({ error: "Сначала примите работу" });
  db.prepare("UPDATE requests SET status = 'paid', payment_status = 'paid_pilot', updated_at = ? WHERE id = ?").run(now(), id);
  addEvent(id, req.user.name, "Клиент подтвердил оплату в пилотном контуре");
  res.json(requestBundle(id));
});

app.post("/api/requests/:id/media", auth, upload.single("file"), (req, res) => {
  const id = Number(req.params.id);
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  if (!canSee(req.user, request) || !req.file) return res.status(400).json({ error: "Не удалось сохранить файл" });
  const kind = String(req.body?.kind || "photo").slice(0, 20);
  db.prepare("INSERT INTO media (request_id, user_id, kind, filename, original_name, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    id, req.user.id, kind, req.file.filename, req.file.originalname || "file", now()
  );
  addEvent(id, req.user.name, "Добавлен файл к заявке");
  res.json(requestBundle(id));
});

app.get("/api/media/:id", auth, (req, res) => {
  const media = db.prepare("SELECT * FROM media WHERE id = ?").get(Number(req.params.id));
  if (!media) return res.status(404).json({ error: "Файл не найден" });
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(media.request_id);
  if (!canSee(req.user, request)) return res.status(404).json({ error: "Файл не найден" });
  res.sendFile(path.join(uploadsDir(), media.filename));
});

app.use((error, _req, res, _next) => {
  res.status(400).json({ error: error.message || "Ошибка запроса" });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`FEAL API http://0.0.0.0:${port}`);
});
