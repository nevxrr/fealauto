import { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { api, getToken, mediaUrl, setToken } from "./api.js";
import { money, STATUS } from "./status.js";

function Icon({ name }) {
  const common = { className: "icon", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.8" };
  if (name === "user") return <svg {...common}><circle cx="12" cy="8" r="3.2" /><path d="M5 19c1-3.2 3.4-5 7-5s6 1.8 7 5" /></svg>;
  if (name === "lock") return <svg {...common}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
  if (name === "eye") return <svg {...common}><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.4" /></svg>;
  if (name === "eyeoff") return <svg {...common}><path d="M3 3l18 18" /><path d="M10.6 6.2A10 10 0 0 1 12 6c6.5 0 10 6 10 6a16 16 0 0 1-3.2 3.6" /><path d="M6.1 6.7C3.8 8.3 2 12 2 12s3.5 6 10 6c1.4 0 2.7-.3 3.8-.8" /></svg>;
  return null;
}

function Logo() {
  return <div className="logo"><span>FEAL</span>EXPERT</div>;
}

function useSession() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  useEffect(() => {
    if (!getToken()) return;
    api("/api/me").then((data) => setUser(data.user)).catch(() => setToken("")).finally(() => setReady(true));
  }, []);
  return { user, setUser, ready };
}

function AuthScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", login: "", password: "" });
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const data = await api(path, { method: "POST", body: JSON.stringify(form) });
      setToken(data.token);
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <main className="phone">
        <form className="screen auth" onSubmit={submit}>
          <Logo />
          <div className="tabs">
            <button type="button" className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Вход</button>
            <button type="button" className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Регистрация</button>
          </div>
          {mode === "register" && (
            <>
              <label className="field"><Icon name="user" /><input value={form.name} onChange={set("name")} placeholder="ФИО" autoComplete="name" /></label>
              <label className="field"><input value={form.phone} onChange={set("phone")} placeholder="Телефон" inputMode="tel" autoComplete="tel" /></label>
            </>
          )}
          <label className="field"><Icon name="user" /><input value={form.login} onChange={set("login")} placeholder="Логин" autoComplete="username" /></label>
          <label className="field">
            <Icon name="lock" />
            <input value={form.password} onChange={set("password")} placeholder="Пароль" type={show ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            <button className="eye" type="button" onClick={() => setShow((value) => !value)} aria-label="Показать пароль"><Icon name={show ? "eye" : "eyeoff"} /></button>
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn" disabled={busy}>{mode === "login" ? "Войти" : "Зарегистрироваться"}</button>
          <p className="hint">Демо: demo / demo123, мастер master / master123, оператор operator / operator123.</p>
        </form>
      </main>
    </div>
  );
}

function Shell({ user, onLogout, children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const items = user.role === "client"
    ? [["/", "Главная"], ["/garage", "Гараж"], ["/requests", "Заявки"]]
    : user.role === "master"
      ? [["/", "Заявки"], ["/garage", "Сервис"], ["/profile", "Профиль"]]
      : [["/", "Очередь"], ["/garage", "Сервисы"], ["/profile", "Профиль"]];
  const path = location.pathname;
  return (
    <div className="page">
      <div className="phone">
        <div className="screen">
          <div className="topbar">
            <Logo />
            <button className="btn ghost" style={{ width: "auto", minHeight: 40, padding: "0 14px", margin: 0 }} onClick={onLogout}>Выйти</button>
          </div>
          {children}
        </div>
        <nav className="nav">
          {items.map(([to, label]) => (
            <button key={to} className={path === to ? "active" : ""} onClick={() => navigate(to)}>{label}</button>
          ))}
        </nav>
      </div>
    </div>
  );
}

function Home({ user }) {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [cars, setCars] = useState([]);
  useEffect(() => {
    api("/api/requests").then(setRequests).catch(() => {});
    if (user.role === "client") api("/api/cars").then(setCars).catch(() => {});
  }, [user.role]);

  if (user.role !== "client") return <StaffHome user={user} requests={requests} />;

  return (
    <>
      <section className="hero">
        <div className="kicker"><span>ИИ-АССИСТЕНТ</span><span>01 / ЗАЯВКА</span></div>
        <h2>Что случилось с автомобилем?</h2>
        <p>Опишите поломку и приложите материалы. ИИ задаст уточняющие вопросы и соберёт заявку для сервиса. Фото смотрит мастер, а не модель.</p>
        <div className="chips"><span className="chip">Текст</span><span className="chip">Фото мастеру</span></div>
        <button className="btn" onClick={() => navigate("/new")}>Начать заявку</button>
      </section>
      <div className="row"><h2>Мой гараж</h2><button className="btn ghost" style={{ width: "auto", minHeight: 40, margin: 0, padding: "0 12px" }} onClick={() => navigate("/garage")}>Открыть</button></div>
      {cars[0] ? <article className="card"><strong>{cars[0].brand} {cars[0].model}</strong><p className="muted">{cars[0].year} · {cars[0].plate || "без номера"}</p></article> : <article className="card"><strong>Добавить автомобиль</strong><p className="muted">Укажите марку, модель и год</p></article>}
      <h2>Мои заявки</h2>
      {requests.length === 0 && <article className="card"><strong>Заявок пока нет</strong><p className="muted">Здесь появятся ваши заявки на ремонт</p></article>}
      {requests.slice(0, 3).map((item) => <RequestCard key={item.id} item={item} />)}
    </>
  );
}

function StaffHome({ user, requests }) {
  return (
    <>
      <h1>{user.role === "master" ? "Заявки сервиса" : "Очередь оператора"}</h1>
      <p className="hint">Мастер принимает заявку, пишет смету и фиксирует работы. Оператор направляет заявку в мастерскую.</p>
      {requests.length === 0 && <article className="card">Пока пусто</article>}
      {requests.map((item) => <RequestCard key={item.id} item={item} />)}
    </>
  );
}

function RequestCard({ item }) {
  const navigate = useNavigate();
  return (
    <button className="card" style={{ width: "100%", textAlign: "left" }} onClick={() => navigate(`/requests/${item.id}`)}>
      <div className="row"><strong>{item.title}</strong><span className="badge">{STATUS[item.status] || item.status}</span></div>
      <p className="muted">{item.symptoms}</p>
    </button>
  );
}

function Garage({ user }) {
  const [cars, setCars] = useState([]);
  const [shops, setShops] = useState([]);
  const [form, setForm] = useState({ brand: "", model: "", year: "2018", plate: "", vin: "" });
  const [error, setError] = useState("");
  const load = () => {
    if (user.role === "client") api("/api/cars").then(setCars);
    api("/api/workshops").then(setShops).catch(() => {});
  };
  useEffect(() => { load(); }, [user.role]);

  async function add(event) {
    event.preventDefault();
    setError("");
    try {
      await api("/api/cars", { method: "POST", body: JSON.stringify({ ...form, year: Number(form.year) }) });
      setForm({ brand: "", model: "", year: "2018", plate: "", vin: "" });
      load();
    } catch (err) { setError(err.message); }
  }

  if (user.role !== "client") {
    return (
      <>
        <h1>Партнёрские сервисы</h1>
        {shops.map((shop) => <article className="card" key={shop.id}><strong>{shop.name}</strong><p className="muted">{shop.area} · {shop.services}</p><p>{shop.phone}</p></article>)}
      </>
    );
  }

  return (
    <>
      <h1>Гараж</h1>
      {cars.map((car) => <article className="card" key={car.id}><strong>{car.brand} {car.model}</strong><p className="muted">{car.year} · {car.plate || "номер не указан"}</p></article>)}
      <form onSubmit={add}>
        <h2>Добавить автомобиль</h2>
        {["brand", "model", "year", "plate", "vin"].map((key) => (
          <label className="field" key={key}><input value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} placeholder={{ brand: "Марка", model: "Модель", year: "Год", plate: "Госномер", vin: "VIN, если есть" }[key]} /></label>
        ))}
        {error && <p className="error">{error}</p>}
        <button className="btn">Сохранить</button>
      </form>
    </>
  );
}

function Requests() {
  const [items, setItems] = useState([]);
  useEffect(() => { api("/api/requests").then(setItems).catch(() => {}); }, []);
  return (
    <>
      <h1>Заявки</h1>
      {items.length === 0 && <article className="card">Заявок пока нет</article>}
      {items.map((item) => <RequestCard key={item.id} item={item} />)}
    </>
  );
}

function NewRequest() {
  const navigate = useNavigate();
  const [cars, setCars] = useState([]);
  const [carId, setCarId] = useState("");
  const [text, setText] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { api("/api/cars").then((rows) => { setCars(rows); if (rows[0]) setCarId(String(rows[0].id)); }).catch(() => {}); }, []);

  async function send(event) {
    event.preventDefault();
    const content = text.trim();
    if (!content) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setText("");
    setBusy(true);
    setError("");
    try {
      const answer = await api("/api/ai/chat", { method: "POST", body: JSON.stringify({ messages: next }) });
      setMessages([...next, { role: "assistant", content: answer.reply }]);
      setDraft(answer.draft);
      setReady(Boolean(answer.ready));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    await createFrom();
  }

  async function createFrom(symptoms) {
    setBusy(true);
    setError("");
    try {
      const created = await api("/api/requests", { method: "POST", body: JSON.stringify({ carId: Number(carId) || null, draft: { ...(draft || {}), symptoms: symptoms || draft?.symptoms || messages.filter((m) => m.role === "user").map((m) => m.content).join("\n"), title: draft?.title || "Заявка на ремонт" }, messages }) });
      navigate(`/requests/${created.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Новая заявка</h1>
      <p className="hint">ИИ уточняет симптомы и собирает заявку. Это не окончательный диагноз.</p>
      <label className="field">
        <select value={carId} onChange={(e) => setCarId(e.target.value)}>
          <option value="">Автомобиль не выбран</option>
          {cars.map((car) => <option key={car.id} value={car.id}>{car.brand} {car.model}, {car.year}</option>)}
        </select>
      </label>
      <div className="chat">
        {messages.map((item, index) => <div key={index} className={`bubble ${item.role}`}>{item.content}</div>)}
      </div>
      {draft && ready && (
        <article className="card">
          <span className="badge warn">Не окончательно</span>
          <h3>{draft.probableCause || "Нужен осмотр"}</h3>
          <p className="muted">Узел: {draft.node || "уточнит мастер"}</p>
          <p className="price">{draft.priceLabel}</p>
          <p className="hint">{draft.disclaimer}</p>
        </article>
      )}
      {error && <p className="error">{error}</p>}
      <form onSubmit={send}>
        <label className="field"><textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Например: при торможении бьёт руль" /></label>
        <button className="btn" disabled={busy}>{busy ? "ИИ отвечает…" : "Отправить"}</button>
      </form>
      {ready && <button className="btn" disabled={busy} onClick={create}>Отправить заявку в сервис</button>}
      {!ready && messages.some((item) => item.role === "user") && (
        <button className="btn ghost" disabled={busy} onClick={() => {
          const symptoms = messages.filter((item) => item.role === "user").map((item) => item.content).join("\n");
          setDraft({ title: "Заявка на ремонт", symptoms, category: "diagnostics", probableCause: "", node: "", urgency: "обычная" });
          createFrom(symptoms);
        }}>Отправить описание мастеру без вывода ИИ</button>
      )}
    </>
  );
}

function RequestDetail({ user }) {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [shops, setShops] = useState([]);
  const [error, setError] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [total, setTotal] = useState("");
  const [report, setReport] = useState("");
  const [extra, setExtra] = useState({ title: "", reason: "", price: "" });
  const load = () => api(`/api/requests/${id}`).then(setItem).catch((err) => setError(err.message));
  useEffect(() => { load(); api("/api/workshops").then(setShops).catch(() => {}); }, [id]);

  async function act(path, body) {
    setError("");
    try {
      const next = await api(path, { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body || {}) });
      setItem(next);
    } catch (err) { setError(err.message); }
  }

  async function openMedia(mediaId) {
    const response = await fetch(mediaUrl(mediaId), { headers: { Authorization: `Bearer ${getToken()}` } });
    const blob = await response.blob();
    window.open(URL.createObjectURL(blob), "_blank");
  }

  if (!item) return <p className="hint">{error || "Загрузка…"}</p>;
  const extrasSum = item.extras.filter((row) => row.status === "approved").reduce((sum, row) => sum + row.price, 0);

  return (
    <>
      <span className="badge">{STATUS[item.status] || item.status}</span>
      <h1>{item.title}</h1>
      <p>{item.symptoms}</p>
      {item.car && <p className="muted">{item.car.brand} {item.car.model}, {item.car.year}</p>}
      {item.probable_cause && <article className="card"><span className="badge warn">Предварительно, не окончательно</span><p>{item.probable_cause}</p><p className="muted">Узел: {item.node || "уточняется"}</p><p className="price">{money(item.price_min)} – {money(item.price_max)}</p></article>}
      {item.workshop && <p className="muted">Сервис: {item.workshop.name}</p>}
      {item.diagnosis && <article className="card"><h3>Заключение мастера</h3><p>{item.diagnosis}</p><p>{item.estimate_note}</p><p className="price">{money(item.estimate_total)}</p></article>}
      {item.extras.map((row) => (
        <article className="card" key={row.id}>
          <div className="row"><strong>{row.title}</strong><span className="badge">{row.status === "pending" ? "Ждёт решения" : row.status === "approved" ? "Согласовано" : "Отклонено"}</span></div>
          <p className="muted">{row.reason}</p>
          <p className="price">{money(row.price)}</p>
          {user.role === "client" && row.status === "pending" && (
            <div className="stack">
              <button className="btn" onClick={() => act(`/api/extras/${row.id}/decide`, { approve: true })}>Согласовать допработу</button>
              <button className="btn danger" onClick={() => act(`/api/extras/${row.id}/decide`, { approve: false })}>Отклонить</button>
            </div>
          )}
        </article>
      ))}
      {item.report && <article className="card"><h3>Итоговый отчёт</h3><p>{item.report}</p></article>}
      {item.media?.length > 0 && <div className="media-list">{item.media.map((file) => <button key={file.id} className="btn ghost" onClick={() => openMedia(file.id)}>{file.original_name}</button>)}</div>}
      <div className="timeline">{item.events.map((event) => <div key={event.id}>{event.text}</div>)}</div>
      {error && <p className="error">{error}</p>}

      {user.role === "operator" && item.status === "submitted" && (
        <div className="stack">
          {shops.map((shop) => <button key={shop.id} className="btn ghost" onClick={() => act(`/api/requests/${item.id}/assign`, { workshopId: shop.id })}>Направить в {shop.name}</button>)}
        </div>
      )}
      {user.role === "master" && ["submitted", "assigned"].includes(item.status) && <button className="btn" onClick={() => act(`/api/requests/${item.id}/accept`)}>Принять заявку</button>}
      {user.role === "master" && ["accepted", "estimate_rejected"].includes(item.status) && (
        <form onSubmit={(e) => { e.preventDefault(); act(`/api/requests/${item.id}/estimate`, { diagnosis, note: "Смета после осмотра", total: Number(total) }); }}>
          <label className="field"><textarea value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Что показал осмотр" /></label>
          <label className="field"><input value={total} onChange={(e) => setTotal(e.target.value)} placeholder="Сумма сметы, ₽" inputMode="numeric" /></label>
          <button className="btn">Отправить смету</button>
        </form>
      )}
      {user.role === "client" && item.status === "estimate_pending" && (
        <div className="stack">
          <button className="btn" onClick={() => act(`/api/requests/${item.id}/estimate/decide`, { approve: true })}>Согласовать смету</button>
          <button className="btn danger" onClick={() => act(`/api/requests/${item.id}/estimate/decide`, { approve: false })}>Отклонить смету</button>
        </div>
      )}
      {user.role === "master" && ["in_repair", "extra_pending"].includes(item.status) && (
        <>
          <form onSubmit={(e) => { e.preventDefault(); act(`/api/requests/${item.id}/extras`, { ...extra, price: Number(extra.price) }); }}>
            <h3>Дополнительная работа</h3>
            <label className="field"><input value={extra.title} onChange={(e) => setExtra({ ...extra, title: e.target.value })} placeholder="Что нужно сделать" /></label>
            <label className="field"><input value={extra.reason} onChange={(e) => setExtra({ ...extra, reason: e.target.value })} placeholder="Почему это нужно" /></label>
            <label className="field"><input value={extra.price} onChange={(e) => setExtra({ ...extra, price: e.target.value })} placeholder="Цена, ₽" inputMode="numeric" /></label>
            <button className="btn ghost">Запросить согласование</button>
          </form>
          <form onSubmit={(e) => { e.preventDefault(); act(`/api/requests/${item.id}/report`, { report }); }}>
            <label className="field"><textarea value={report} onChange={(e) => setReport(e.target.value)} placeholder="Итоговый отчёт для клиента" /></label>
            <button className="btn">Отправить на приёмку</button>
          </form>
        </>
      )}
      {user.role === "client" && item.status === "ready" && (
        <div className="stack">
          <button className="btn" onClick={() => act(`/api/requests/${item.id}/accept-result`, { dispute: false })}>Принять работу</button>
          <button className="btn danger" onClick={() => act(`/api/requests/${item.id}/accept-result`, { dispute: true })}>Открыть спор</button>
        </div>
      )}
      {user.role === "client" && item.status === "accepted_by_client" && (
        <article className="card">
          <p>К оплате {money((item.estimate_total || 0) + extrasSum)}</p>
          <p className="hint">Пилотный контур: оплата подтверждается в приложении, деньги через платёжного партнёра на этом шаге не списываются.</p>
          <button className="btn" onClick={() => act(`/api/requests/${item.id}/pay`)}>Подтвердить оплату</button>
        </article>
      )}
      <label className="btn ghost" style={{ display: "grid", placeItems: "center" }}>
        Приложить фото для мастера
        <input hidden type="file" accept="image/*,video/*" onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const body = new FormData();
          body.append("file", file);
          body.append("kind", file.type.startsWith("video") ? "video" : "photo");
          act(`/api/requests/${item.id}/media`, body);
        }} />
      </label>
    </>
  );
}

function Profile({ user }) {
  return (
    <>
      <h1>Профиль</h1>
      <article className="card"><strong>{user.name}</strong><p className="muted">{user.login} · {user.phone || "телефон не указан"}</p><p className="muted">Роль: {user.role === "client" ? "клиент" : user.role === "master" ? "мастер" : "оператор"}</p></article>
      <p className="hint">Ключ модели и база хранятся только на сервере. В браузер они не попадают.</p>
    </>
  );
}

export default function App() {
  const { user, setUser, ready } = useSession();
  const navigate = useNavigate();
  const logout = () => { setToken(""); setUser(null); navigate("/"); };
  const authed = useMemo(() => Boolean(user), [user]);
  if (!ready) return <div className="page"><div className="phone"><div className="screen">Загрузка…</div></div></div>;
  if (!authed) return <AuthScreen onAuth={setUser} />;
  return (
    <Shell user={user} onLogout={logout}>
      <Routes>
        <Route path="/" element={<Home user={user} />} />
        <Route path="/garage" element={<Garage user={user} />} />
        <Route path="/requests" element={<Requests />} />
        <Route path="/requests/:id" element={<RequestDetail user={user} />} />
        <Route path="/new" element={user.role === "client" ? <NewRequest /> : <Navigate to="/" />} />
        <Route path="/profile" element={<Profile user={user} />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Shell>
  );
}
