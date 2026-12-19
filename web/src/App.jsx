import "@fontsource-variable/unbounded";
import "@fontsource-variable/manrope";
import logo from "./feal.png";
import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { api, getToken, mediaUrl, setToken } from "./api.js";
import { money, STATUS } from "./status.js";

const PATHS = {
  spark: <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" />,
  user: <><circle cx="12" cy="8" r="3.2" /><path d="M5.2 19c1.1-3.1 3.5-4.8 6.8-4.8s5.7 1.7 6.8 4.8" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="2.2" /><path d="M8.2 11V8.2a3.8 3.8 0 0 1 7.6 0V11" /></>,
  eye: <><path d="M2.5 12s3.4-6.2 9.5-6.2S21.5 12 21.5 12 18.1 18.2 12 18.2 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.5" /></>,
  eyeoff: <><path d="M3 3l18 18" /><path d="M10.4 6.3A10 10 0 0 1 12 6.2c6.1 0 9.5 5.8 9.5 5.8a16 16 0 0 1-3.1 3.5" /><path d="M6.4 6.8C4 8.4 2.5 12 2.5 12s3.4 6.2 9.5 6.2c1.3 0 2.5-.3 3.6-.8" /></>,
  home: <><path d="M4 11.2 12 4.5l8 6.7" /><path d="M6.5 10.5V19h11v-8.5" /></>,
  garage: <><path d="M4 16.5h16" /><path d="M6.2 16.5 7.4 11h9.2l1.2 5.5" /><path d="M8 11 9.2 7.8h5.6L16 11" /><circle cx="8" cy="17.6" r="1.3" /><circle cx="16" cy="17.6" r="1.3" /></>,
  requests: <><path d="M7 4.5h7.2L18.5 9v10.5H7z" /><path d="M14 4.5V9h4.5" /><path d="M9.5 13h5" /><path d="M9.5 16.2h3.4" /></>,
  plus: <><path d="M12 6v12" /><path d="M6 12h12" /></>,
  arrow: <><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></>,
  photo: <><path d="M2 9q0-2 2-2h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z"/><circle cx="12" cy="13" r="3.5"/></>,
  audio: <><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M6 10v2a6 6 0 0 0 12 0v-2M12 18v4m-3 0h6"/></>,
  video: <><rect x="3.5" y="7" width="12" height="10" rx="2" /><path d="m15.5 10.2 5-2.4v8.4l-5-2.4z" /></>,
  car: <path d="M3 17h18v-5l-2-2-2-5H7l-2 5-2 2zM5 10h14M5 17v2m14-2v2M6 14h2m8 0h2"/> ,
};

function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name] || null}
    </svg>
  );
}

function Logo({ compact = false }) {
  return <img className={compact ? "logo compact" : "logo"} src={logo} alt="FEAL EXPERT" />;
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
      <main className="login">
        <form className="screen auth" onSubmit={submit}>
          <Logo />
          <div className="tabs">
            <button type="button" className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>Вход</button>
            <button type="button" className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Регистрация</button>
          </div>
          {mode === "register" && (
            <>
              <label className="field"><Icon name="user" /><input value={form.name} onChange={set("name")} placeholder="ФИО" autoComplete="name" /></label>
              <label className="field"><Icon name="user" /><input value={form.phone} onChange={set("phone")} placeholder="Телефон" inputMode="tel" autoComplete="tel" /></label>
            </>
          )}
          <label className="field"><Icon name="user" /><input value={form.login} onChange={set("login")} placeholder="Логин" autoComplete="username" /></label>
          <label className="field">
            <Icon name="lock" />
            <input value={form.password} onChange={set("password")} placeholder="Пароль" type={show ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            <button className="eye" type="button" onClick={() => setShow((value) => !value)} aria-label="Показать пароль"><Icon name={show ? "eye" : "eyeoff"} /></button>
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? "Подождите…" : mode === "login" ? "Войти" : "Зарегистрироваться"}</button>
        </form>
      </main>
    </div>
  );
}

function Shell({ user, children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const items = user.role === "client"
    ? [["/", "Главная", "home"], ["/garage", "Гараж", "car"], ["/requests", "Заявки", "requests"]]
    : user.role === "master"
      ? [["/", "Заявки", "requests"], ["/garage", "Сервис", "garage"], ["/profile", "Профиль", "user"]]
      : [["/", "Очередь", "requests"], ["/garage", "Сервисы", "garage"], ["/profile", "Профиль", "user"]];
  const path = location.pathname;
  return (
    <div className="page">
      <div className={path === "/" && user.role === "client" ? "phone client-home" : "phone"}>
        <header className="topbar">
          <Logo compact />
          <button className="quiet" type="button" onClick={() => navigate("/profile")}>
            <Icon name="user" /> Профиль
          </button>
        </header>
        <nav className="nav">
          {items.map(([to, label, icon]) => (
            <button key={to} className={path === to || (to !== "/" && path.startsWith(to)) ? "active" : ""} onClick={() => navigate(to)}>
              <span><Icon name={icon} /></span>
              {label}
            </button>
          ))}
          {user.role === "client" && (
            <button className={path === "/profile" ? "account-link active" : "account-link"}
              aria-label="Профиль" onClick={() => navigate("/profile")}>
              {(user.name || user.login || "П")[0].toUpperCase()}
            </button>
          )}
        </nav>
        <main className="screen" key={path}>{children}</main>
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

  const car = cars[0];
  return (
    <>
      <section className="hero">
        <div className="kicker">
          <span><Icon name="spark" />ИИ-АССИСТЕНТ</span>
          01 / ЗАЯВКА
        </div>
        <h2>Что случилось<br />с автомобилем?</h2>
        <p>Опишите поломку и приложите материалы. ИИ задаст уточняющие вопросы и соберёт заявку для сервиса.</p>
        <div className="formats">
          <span><Icon name="photo" />Фото</span>
          <span><Icon name="audio" />Аудио</span>
          <span><Icon name="video" />Видео</span>
        </div>
        <button className="btn" onClick={() => navigate("/new")}>Начать заявку <Icon name="arrow" /></button>
      </section>
      <div className="dashboard"><section>
      <h2 className="section-title">Мой гараж</h2>
      <button className="tile" type="button" onClick={() => navigate("/garage")}>
        <span className="glyph"><Icon name="car" /></span>
        <span>
          <strong>{car ? `${car.brand} ${car.model}` : "Добавить автомобиль"}</strong>
          <p className="muted">{car ? `${car.year}${car.plate ? ` · ${car.plate}` : ""}` : "Укажите марку, модель и год"}</p>
        </span>
        <span className="plus"><Icon name="plus" /></span>
      </button>
      </section><section>
      <h2 className="section-title">Мои заявки</h2>
      {requests.length === 0 && (
        <button className="tile" type="button" onClick={() => navigate("/requests")}>
          <span className="glyph"><Icon name="requests" /></span>
          <span>
            <strong>Заявок пока нет</strong>
            <p className="muted">Здесь появятся ваши заявки на ремонт</p>
          </span>
        </button>
      )}
      {requests.slice(0, 3).map((item) => <RequestCard key={item.id} item={item} />)}
      </section></div>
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
      {cars.map((car) => (
        <article className="tile" key={car.id}>
          <span className="glyph"><Icon name="car" /></span>
          <span><strong>{car.brand} {car.model}</strong><p className="muted">{car.year} · {car.plate || "номер не указан"}</p></span>
        </article>
      ))}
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
      {items.length === 0 && (
        <article className="tile">
          <span className="glyph"><Icon name="requests" /></span>
          <span>
            <strong>Заявок пока нет</strong>
            <p className="muted">Здесь появятся ваши заявки на ремонт</p>
          </span>
        </article>
      )}
      {items.map((item) => <RequestCard key={item.id} item={item} />)}
    </>
  );
}

function NewRequest({ user }) {
  const hintsEnabled = localStorage.getItem("repair-hints:" + user.login) !== "off";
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

  const chat = useRef(null);
  const input = useRef(null);
  const [thinking, setThinking] = useState(false);

  useEffect(() => {
    chat.current.scrollTop = chat.current.scrollHeight;
  }, [messages, busy]);

  async function send(event) {
    event.preventDefault();
    const content = text.trim();
    if (busy || !content) return;
    const next = [...messages, { role: "user", content }];
    setThinking(true);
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
      setMessages(messages);
      setText(content);
      setError("Не удалось получить ответ. Попробуйте ещё раз.");
    } finally {
      setThinking(false);
      setBusy(false);
    }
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
      <div className="chat-heading">
        <button className="back" type="button" onClick={() => navigate("/")}>Назад</button>
        <h1>Новая заявка</h1>
      </div>
      <p className="hint">Фото, аудио и видео можно приложить после создания заявки.</p>
      <label className="field select">
        <Icon name="car" />
        <select value={carId} onChange={(e) => setCarId(e.target.value)}>
          <option value="">Автомобиль не выбран</option>
          {cars.map((car) => <option key={car.id} value={car.id}>{car.brand} {car.model}, {car.year}</option>)}
        </select>
      </label>
      <div className="chat" ref={chat} role="log" aria-label="Диалог с ассистентом">
        {!messages.length && <div className="greeting">
          <Logo compact />
          <h2>Что случилось?</h2>
          <p>Опишите проблему с автомобилем</p>
        </div>}
        <div className="bubble assistant intro">Что вас беспокоит? Расскажите, когда появляется проблема и как она проявляется.</div>
        {hintsEnabled && !messages.length && <div className="examples">
          {["Стук в подвеске", "Бьёт руль при торможении", "Не заводится двигатель"].map(example =>
            <button type="button" key={example} onClick={() => {
              setText(example);
              input.current.focus();
            }}>{example}</button>
          )}
        </div>}
        {messages.map((item, index) => <div key={index} className={`bubble ${item.role}`}>{item.content}</div>)}
        {thinking && <div className="thinking" role="status">Ассистент думает<i /><i /><i /></div>}
      {draft && ready && (
        <article className="card">
          <span className="badge warn">Предварительная оценка</span>
          <h3>{draft.probableCause || "Нужен осмотр"}</h3>
          <p className="muted">Узел: {draft.node || "уточнит мастер"}</p>
          <p className="price">{draft.priceLabel}</p>
          <p className="hint">{draft.disclaimer}</p>
        </article>
      )}
      {error && <p className="error">{error}</p>}
      {ready && <button className="btn" disabled={busy} onClick={() => createFrom()}>Отправить заявку в сервис</button>}
      {!busy && !ready && messages.some((item) => item.role === "user") && (
        <button className="btn ghost" disabled={busy} onClick={() => {
          const symptoms = messages.filter((item) => item.role === "user").map((item) => item.content).join("\n");
          setDraft({ title: "Заявка на ремонт", symptoms, category: "diagnostics", probableCause: "", node: "", urgency: "обычная" });
          createFrom(symptoms);
        }}>Передать мастеру без уточнений</button>
      )}
      </div>
      <form className="composer field" onSubmit={send}>
        <textarea ref={input} rows={2} value={text} readOnly={busy}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer:fine)").matches) {
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }
          }}
          aria-label="Сообщение" placeholder="Опишите симптомы…" />
        <button className="btn" aria-label="Отправить" disabled={busy || !text.trim()}><Icon name="arrow" /></button>
      </form>
    </>
  );
}

function RequestDetail({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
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
      <div className="detail-head">
        <button className="back" type="button" onClick={() => navigate("/requests")}>К заявкам</button>
        <span className="badge">{STATUS[item.status] || item.status}</span>
      </div>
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
        Приложить фото, аудио или видео
        <input hidden type="file" accept="image/*,audio/*,video/*" onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const body = new FormData();
          body.append("file", file);
          body.append("kind", file.type.startsWith("image/") ? "photo" : file.type.split("/")[0]);
          act(`/api/requests/${item.id}/media`, body);
        }} />
      </label>
    </>
  );
}

function Profile({ user, onLogout }) {
  const navigate = useNavigate();
  const [panel, setPanel] = useState("");
  const key = "repair-hints:" + user.login;
  const [hints, setHints] = useState(() => localStorage.getItem(key) !== "off");
  const name = user.name || user.login || "Пользователь";
  const avatar = <span className="avatar">{name[0].toUpperCase()}</span>;
  return (
    <div className="account">
      <h1>
        {panel && <button aria-label="Назад" onClick={() => setPanel("")}><Icon name="arrow" /></button>}
        {panel || "Профиль"}
      </h1>
      {!panel && <>
        <button className="card profile" onClick={() => setPanel("Личные данные")}>
          {avatar}
          <span><strong>{name}</strong><small>{user.phone || user.login}</small></span>
        </button>
        {user.role === "client" && <div className="card">
          <button onClick={() => navigate("/garage")}><Icon name="car" />Мои автомобили</button>
          <button onClick={() => navigate("/requests")}><Icon name="requests" />Мои заявки</button>
        </div>}
        <div className="card">
          <button onClick={() => setPanel("Личные данные")}>
            <Icon name="user" /><span>Профиль<small>Имя, телефон, логин</small></span>
          </button>
          <button onClick={() => setPanel("Настройки")}>
            <Icon name="spark" /><span>Настройки<small>Подсказки в чате</small></span>
          </button>
        </div>
        <button className="card logout" onClick={onLogout}>Выйти</button>
      </>}
      {panel === "Личные данные" && <div className="card details">
        {avatar}
        <small>Имя</small>{name}
        <small>Телефон</small>{user.phone || "Не указан"}
        <small>Логин</small>{user.login}
        <small>Роль</small>{user.role === "client" ? "Клиент" : user.role === "master" ? "Мастер" : "Оператор"}
      </div>}
      {panel === "Настройки" && <label className="card preference">
        Показывать примеры в чате
        <input type="checkbox" role="switch" checked={hints} onChange={event => {
          const enabled = event.target.checked;
          localStorage.setItem(key, enabled ? "on" : "off");
          setHints(enabled);
        }} />
      </label>}
    </div>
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
    <Shell user={user}>
      <Routes>
        <Route path="/" element={<Home user={user} />} />
        <Route path="/garage" element={<Garage user={user} />} />
        <Route path="/requests" element={<Requests />} />
        <Route path="/requests/:id" element={<RequestDetail user={user} />} />
        <Route path="/new" element={user.role === "client" ? <NewRequest user={user} /> : <Navigate to="/" />} />
        <Route path="/profile" element={<Profile user={user} onLogout={logout} />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Shell>
  );
}
