import "@fontsource-variable/unbounded";
import "@fontsource-variable/manrope";
import Dashboard from "./Dashboard";
import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { prefetch, updateQuery, useQuery } from "./queries.js";
import { api, getToken, mediaUrl, setToken } from "./api.js";
import { money, STATUS } from "./status.js";

import {
  X, ChevronLeft, ArrowLeft, ArrowUp, CarFront, ChevronDown, ClipboardList, Eye, EyeOff,
  House, LockKeyhole, Paperclip, Phone, Settings2, Sparkles, UserRound, Warehouse
} from "lucide-react";

const icons = {
  user: UserRound, phone: Phone, lock: LockKeyhole, eye: Eye, eyeoff: EyeOff,
  home: House, car: CarFront, garage: Warehouse, requests: ClipboardList,
  attach: Paperclip, spark: Sparkles, settings: Settings2, send: ArrowUp, down: ChevronDown
};

function Icon({ name }) {
  const Glyph = icons[name];
  return <Glyph className="icon" strokeWidth={1.8} aria-hidden="true" />;
}

function Back({ onClick, iconOnly = false }) {
  const navigate = useNavigate();
  function previous() {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/", { replace: true });
  }
  return <button className={iconOnly ? "back glass-back" : "back"} type="button" aria-label="Назад" onClick={onClick || previous}>
    {iconOnly ? <ChevronLeft size={24} /> : <><ArrowLeft size={19} /> Назад</>}
  </button>;
}

function Logo({ compact = false }) {
  return <div className={compact ? "logo compact" : "logo"}><b>FEAL</b>EXPERT</div>;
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
  const [credentials, setCredentials] = useState(false);
  const personal = mode === "register" && !credentials;
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", login: "", password: "" });
  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (personal) {
      if (form.name.trim().length < 2 || /\d/.test(form.name)) return setError("Укажите имя без цифр");
      if (form.phone.replace(/\D/g, "").length < 10) return setError("Проверьте номер телефона");
      setCredentials(true);
      setError("");
      return;
    }
    setBusy(true);
    setError("");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const data = await api(path, { method: "POST", body: JSON.stringify(form), signal: controller.signal });
      setToken(data.token);
      onAuth(data.user);
    } catch (err) {
      setError(controller.signal.aborted
        ? "Сервер долго не отвечает. Попробуйте ещё раз."
        : err instanceof TypeError ? "Не удалось связаться с сервером. Проверьте подключение и повторите попытку." : err.message);
    } finally {
      clearTimeout(timeout);
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <main className="login">
        <form className="screen auth" onSubmit={submit}>
          <Logo />
          <div className="tabs">
            <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setCredentials(false); setError(""); }}>Вход</button>
            <button type="button" className={mode === "register" ? "active" : ""} onClick={() => { setMode("register"); setCredentials(false); setError(""); }}>Регистрация</button>
          </div>
          {mode === "register" && <>
            <Back onClick={() => {
              if (credentials) setCredentials(false);
              else setMode("login");
              setError("");
            }} />
            <h2>{personal ? "Контакты" : "Данные для входа"}</h2>
          </>}
          {personal && (
            <>
              <label className="field"><Icon name="user" /><input value={form.name} onChange={set("name")} placeholder="ФИО" autoComplete="name" /></label>
              <label className="field"><Icon name="phone" /><input value={form.phone} onChange={set("phone")} placeholder="Телефон" inputMode="tel" autoComplete="tel" /></label>
            </>
          )}
          {!personal && <>
          <label className="field"><Icon name="user" /><input required value={form.login} onChange={set("login")} placeholder="Логин" autoComplete="username" /></label>
          <label className="field">
            <Icon name="lock" />
            <input required value={form.password} onChange={set("password")} placeholder="Пароль" type={show ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            <button className="eye" type="button" onClick={() => setShow((value) => !value)} aria-label={show ? "Скрыть пароль" : "Показать пароль"}><Icon name={show ? "eye" : "eyeoff"} /></button>
          </label>
          </>}
          {error && <p className="error">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? "Подождите…" : mode === "login" ? "Войти" : personal ? "Продолжить" : "Зарегистрироваться"}</button>
        </form>
      </main>
    </div>
  );
}

function Shell({ user, children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const items = user.role === "client"
    ? [["/", "Главная", "home"], ["/requests", "Заявки", "requests"]]
    : user.role === "master"
      ? [["/", "Заявки", "requests"], ["/garage", "Сервис", "garage"], ["/profile", "Профиль", "user"]]
      : [["/", "Очередь", "requests"], ["/garage", "Сервисы", "garage"], ["/profile", "Профиль", "user"]];
  const path = location.pathname;
  const [selectedId, setSelectedId] = useState("");
  const client = user.role === "client";
  const chatOpen = client && path === "/new";
  return (
    <div className="page">
      <div className={chatOpen ? "phone chat-open" : "phone"}>
        <header className="topbar">
          <Logo compact />
          <button className="quiet" type="button" onClick={() => path !== "/profile" && navigate("/profile")}>
            <Icon name="user" /> Профиль
          </button>
        </header>
        <nav className="nav">
          {items?.map(([to, label, icon]) => (
            <button key={to} className={path === to || (to !== "/" && path.startsWith(to)) ? "active" : ""} onClick={() => path !== to && navigate(to)}>
              <span><Icon name={icon} /></span>
              {label}
            </button>
          ))}
          {user.role === "client" && (
            <button className={path.startsWith("/profile") ? "account-link active" : "account-link"}
              aria-label="Профиль" onClick={() => path !== "/profile" && navigate("/profile")}>
              {(user.name || user.login || "П")[0].toUpperCase()}
            </button>
          )}
        </nav>
        {client && <main className="conversation" hidden={!chatOpen}>
          <div className="chat-bar"><Back iconOnly /><h1>Запись в сервис</h1></div>
          <NewRequest user={user} active={chatOpen} selectedId={selectedId} setSelectedId={setSelectedId} />
        </main>}
        {!chatOpen && <main className="screen" key={path}>
          {path !== "/" && !path.startsWith("/garage") && <Back />}
          {client && path === "/" ?
            <Dashboard user={user} selectedId={selectedId} selectCar={setSelectedId}
              addForm={onAdded => <VehicleWizard onAdded={onAdded} />}
              renderRequest={item => <RequestCard key={item.id} item={item} />} />
            : children}
        </main>}
      </div>
    </div>
  );
}

function CollectionStatus({ data, error }) {
  if (data) return null;
  return error
    ? <p className="error" role="alert">{error}</p>
    : <p className="hint" role="status">Загрузка…</p>;
}

function cacheRequest(item) {
  updateQuery(`/api/requests/${item.id}`, () => item);
  updateQuery("/api/requests", rows => rows
    ? [item, ...rows.filter(row => row.id !== item.id)].sort((a, b) => b.id - a.id)
    : rows);
}

function StaffHome({ user }) {
  const { data: requests, error } = useQuery("/api/requests");
  return (
    <>
      <h1>{user.role === "master" ? "Заявки сервиса" : "Очередь оператора"}</h1>
      <p className="hint">Мастер принимает заявку, пишет смету и фиксирует работы. Оператор направляет заявку в мастерскую.</p>
      <CollectionStatus data={requests} error={error} />
      {requests?.length === 0 && <article className="card">Пока пусто</article>}
      {requests?.map((item) => <RequestCard key={item.id} item={item} />)}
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

const carFields = [
  ["brand", "Марка", "Например, Toyota"],
  ["model", "Модель", "Например, Camry"],
  ["year", "Год выпуска", "ГГГГ"],
  ["mileage", "Пробег, км", "Текущий пробег"],
];

function Garage({ user }) {
  const client = user.role === "client";
  const { data: rows, error } = useQuery(client ? "/api/cars" : "/api/workshops");
  const dialog = useRef(null);
  const navigate = useNavigate();
  const fromChat = useLocation().state?.fromChat;
  const [open, setOpen] = useState(Boolean(fromChat));
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  return <>
    <Back />
    <h1>{client ? "Гараж" : "Партнёрские сервисы"}</h1>
    <CollectionStatus data={rows} error={error} />
    {!client && rows?.map(shop => <article className="card" key={shop.id}>
      <strong>{shop.name}</strong><p className="muted">{shop.area} · {shop.services}</p><p>{shop.phone}</p>
    </article>)}
    {client && <>
      {rows?.map(car => <article className="tile" key={car.id}>
        <span className="glyph"><Icon name="car" /></span>
        <span><strong>{car.brand} {car.model}</strong><p className="muted">{[car.year, car.plate].filter(Boolean).join(" · ")}</p></span>
      </article>)}
      <button className="btn" onClick={() => setOpen(true)}>Добавить автомобиль</button>
      <dialog className="add-vehicle-dialog" aria-label="Добавить автомобиль" ref={dialog}
        onClose={() => { setOpen(false); if (fromChat) navigate(-1); }}>
        <button className="dismiss" aria-label="Закрыть" onClick={() => dialog.current.close()}><X /></button>
        {open && <VehicleWizard onAdded={() => dialog.current?.close()} />}
      </dialog>
    </>}
  </>;
}

function VehicleWizard({ onAdded }) {
  const formRef = useRef(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const sheet = formRef.current?.closest("dialog");
    if (!viewport || !sheet) return;
    function fitSheet() {
      const bottom = document.documentElement.clientHeight - viewport.height - viewport.offsetTop;
      sheet.style.setProperty("--sheet-bottom", `${Math.max(0, bottom)}px`);
      sheet.style.setProperty("--sheet-visible-height", `${viewport.height}px`);
    }
    fitSheet();
    viewport.addEventListener("resize", fitSheet);
    viewport.addEventListener("scroll", fitSheet);
    return () => {
      viewport.removeEventListener("resize", fitSheet);
      viewport.removeEventListener("scroll", fitSheet);
      sheet.style.removeProperty("--sheet-bottom");
      sheet.style.removeProperty("--sheet-visible-height");
    };
  }, []);
  const [form, setForm] = useState({ vin: "", plate: "" });
  const [step, setStep] = useState("vin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const vin = step === "vin";
  const details = step === "details";
  const direct = step === "direct";
  const field = vin ? "vin" : "plate";
  const valid = vin ? /^[A-HJ-NPR-Z0-9]{17}$/.test(form.vin) : /^[А-ЯA-Z0-9]{4,12}$/.test(form.plate);
  function go(next) {
    setError("");
    setStep(next);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || (!details && !valid)) return;
    if (!vin && !details) {
      if (direct) {
        setForm({ plate: form.plate, vin: "", mileage: form.mileage });
        setHint("");
      }
      return go("details");
    }
    setBusy(true);
    setError("");
    const token = getToken();
    try {
      if (vin) {
        const data = await api("/api/cars/vin", { method: "POST", body: JSON.stringify({ vin: form.vin }) })
          .catch(() => null);
        setHint(!data ? "Каталог недоступен. Заполните данные вручную." :
          data.brand || data.model ? "Проверьте данные из каталога" : "VIN не найден. Заполните данные вручную.");
        setForm({ ...form, brand: data?.brand, model: data?.model, year: data?.year });
        go("plate");
        return;
      }
      const car = await api("/api/cars", {
        method: "POST", body: JSON.stringify({ ...form, mileage: Number(form.mileage), year: Number(form.year) })
      });
      if (token !== getToken()) return;
      updateQuery("/api/cars", rows => rows ? [car, ...rows.filter(row => row.id !== car.id)] : rows);
      onAdded(car);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <form ref={formRef} className="vehicle-form wizard" onSubmit={submit}>
    {!vin && <button className="dismiss previous" type="button" aria-label="Назад"
      onClick={() => go(details ? (form.vin ? "plate" : "direct") : "vin")}><ChevronLeft /></button>}
    <h2>{vin ? <>Добавить автомобиль<br />в гараж</> : details ? "Данные автомобиля" : "Госномер"}</h2>
    <p>{vin ? "VIN указан в ПТС, СТС и на кузове автомобиля" : details ? hint || "Укажите данные вручную" :
      direct ? "Данные автомобиля вы заполните на следующем шаге" : [form.brand, form.model, form.year].filter(Boolean).join(" ") || hint}</p>
    {details ? <div className="vehicle-grid">{carFields.map(([key, title, placeholder]) =>
      <label key={key}>{title}
        <input value={form[key] || ""} placeholder={placeholder} required
          {...(key === "mileage" ? { type: "number", min: 0, max: 99999999, inputMode: "numeric" } : {})}
          {...(key === "year" ? { type: "number", min: 1970, max: 2027, inputMode: "numeric" } : {})}
          onChange={e => setForm({ ...form, [key]: e.target.value })} />
      </label>)}</div> :
      <label className="registration-field" key={field}>{vin ? "VIN" : "Госномер"}
        <input autoComplete="off" autoCapitalize="characters" spellCheck={false} readOnly={busy}
          placeholder={vin ? "17 символов" : "А123ВС777"} value={form[field]}
          onChange={e => setForm({ ...form, [field]: e.target.value.toUpperCase().replace(/[\s-]/g, "") })} />
      </label>}
    {vin && form.vin && /[^A-HJ-NPR-Z0-9]/.test(form.vin) && <small>Используйте цифры и латинские буквы без I, O и Q</small>}
    {error && <p className="error" role="alert">{error}</p>}
    <footer>
      {vin && <button type="button" disabled={busy} onClick={() => go("direct")}>Добавить по госномеру</button>}
      {step === "plate" && <button type="button" onClick={() => { setForm({ ...form, plate: "" }); go("details"); }}>Пропустить</button>}
      <button className="btn" disabled={busy || (!details && !valid)}>
        {busy ? vin ? "Проверяем VIN…" : "Сохраняем…" : details ? "Сохранить" : "Продолжить"}
      </button>
    </footer>
  </form>;
}

function Requests() {
  const { data: items, error } = useQuery("/api/requests");
  return (
    <>
      <h1>Заявки</h1>
      <CollectionStatus data={items} error={error} />
      {items?.length === 0 && (
        <article className="tile">
          <span className="glyph"><Icon name="requests" /></span>
          <span>
            <strong>Заявок пока нет</strong>
            <p className="muted">Здесь появятся ваши заявки на ремонт</p>
          </span>
        </article>
      )}
      {items?.map((item) => <RequestCard key={item.id} item={item} />)}
    </>
  );
}

function NewRequest({ user, active, selectedId, setSelectedId }) {
  const hintsEnabled = localStorage.getItem("repair-hints:" + user.login) !== "off";
  const navigate = useNavigate();
  const { data: cars } = useQuery("/api/cars", active);
  const selectedCar = cars?.find(car => String(car.id) === selectedId) || cars?.[0];
  const carId = selectedCar ? String(selectedCar.id) : "";
  const beforeAdd = useRef(null);
  const [text, setText] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attachmentStep, setAttachmentStep] = useState(null);
  const [files, setFiles] = useState([]);
  const [createdId, setCreatedId] = useState(null);
  const [complaint, ...details] = [...new Set(
    [...messages.filter(item => item.role === "user").map(item => item.content), text.trim()].filter(Boolean)
  )];
  const symptoms = details.length
    ? [`Жалоба: ${complaint}`, ...details.map(detail => `Уточнение клиента: ${detail}`)].join("\n")
    : complaint || "";
  useEffect(() => {
    if (!active || !cars || !beforeAdd.current) return;
    const added = cars.find(car => !beforeAdd.current.has(car.id));
    if (added) {
      setSelectedId(String(added.id));
      beforeAdd.current = null;
    }
  }, [active, cars]);

  const chat = useRef(null);
  const input = useRef(null);
  const [thinking, setThinking] = useState(false);

  useEffect(() => {
    if (active) chat.current.scrollTop = messages.length ? chat.current.scrollHeight : 0;
  }, [messages, busy, active, attachmentStep]);

  async function send(event) {
    event.preventDefault();
    const content = text.trim();
    if (busy || attachmentStep || !content) return;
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

  function finish(id) {
    setMessages([]);
    setText("");
    setDraft(null);
    setReady(false);
    setAttachmentStep(null);
    setFiles([]);
    setCreatedId(null);
    setError("");
    if (window.location.hash === "#/new") navigate(`/requests/${id}`, { replace: true });
  }

  function selectFiles(event) {
    const picked = Array.from(event.target.files);
    event.target.value = "";
    const valid = picked.filter(file => /^(image|audio|video)\//.test(file.type) && file.size <= 12 * 1024 * 1024);
    setFiles(previous => [...previous, ...valid]);
    setError(valid.length === picked.length ? "" : "Можно прикрепить фото, аудио или видео до 12 МБ на файл.");
  }

  async function submitRequest(attachFiles) {
    if (busy) return;
    if (!createdId && attachmentStep.symptoms.trim().length < 8) {
      setError("Опишите симптомы подробнее");
      return;
    }
    if (createdId && !attachFiles) {
      finish(createdId);
      return;
    }
    setBusy(true);
    setError("");
    let id = createdId;
    const token = getToken();
    try {
      if (!id) {
        const created = await api("/api/requests", {
          method: "POST",
          body: JSON.stringify({ carId: Number(carId) || null, draft: attachmentStep, messages })
        });
        if (token !== getToken()) return;
        cacheRequest(created);
        id = created.id;
        setCreatedId(id);
      }
      if (attachFiles) {
        for (const file of files) {
          const body = new FormData();
          body.append("file", file);
          body.append("kind", file.type.startsWith("image/") ? "photo" : file.type.split("/")[0]);
          const updated = await api(`/api/requests/${id}/media`, { method: "POST", body });
          if (token !== getToken()) return;
          cacheRequest(updated);
          setFiles(remaining => remaining.slice(1));
        }
      }
      finish(id);
    } catch (err) {
      setError(id ? "Заявка отправлена. Не удалось загрузить часть файлов. Можно повторить загрузку или открыть заявку." : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="waves" aria-hidden="true"><i /><i /></div>
      <div className="chat" ref={chat} role="log" aria-label="Диалог с ассистентом">
        <div className="bubble assistant">
          Здравствуйте! Выберите автомобиль и расскажите, что заметили и когда это происходит.
          Я задам уточняющие вопросы и подготовлю заявку, которую вы сможете проверить перед отправкой в сервис.
        </div>
        {error && !attachmentStep && !messages.length && <p className="error" role="alert">{error}</p>}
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
      {draft?.probableCause && ready && !thinking && (
        <article className="card">
          <span className="badge warn">Предварительная оценка</span>
          <h3>{draft.probableCause || "Нужен осмотр"}</h3>
          <p className="muted">Узел: {draft.node || "уточнит мастер"}</p>
          <p className="price">{draft.priceLabel}</p>
          <p className="hint">{draft.disclaimer}</p>
        </article>
      )}
        {error && messages.length > 0 && !attachmentStep && <p className="error" role="alert">{error}</p>}
        {ready && !thinking && !attachmentStep && (
          <button className="btn" onClick={() => {
            setError("");
            setAttachmentStep({ ...draft, title: draft?.title || "Заявка на ремонт", symptoms: draft?.symptoms || symptoms });
          }}>Продолжить к отправке</button>
        )}
        {!busy && !ready && !attachmentStep && symptoms.length >= 8 && (messages.length > 0 || error) && (
          <button className="btn ghost" onClick={() => {
            setError("");
            setAttachmentStep({ title: "Заявка на ремонт", symptoms, category: "diagnostics" });
          }}>Передать мастеру без уточнений</button>
        )}
        {attachmentStep && (
          <section className="card attachments">
            <h3>{createdId ? "Файлы к заявке" : "Можете приложить фото, аудио или видео?"}</h3>
            {!createdId && <label className="vehicle-form">
              Описание для мастера
              <textarea value={attachmentStep.symptoms} maxLength={2000} rows={4} disabled={busy}
                onChange={event => {
                  const value = event.target.value;
                  setAttachmentStep(current => ({ ...current, symptoms: value }));
                }} />
            </label>}
            {!createdId && <p className="muted">Например, фото повреждения, запись звука или видео с симптомом. До 12 МБ на файл.</p>}
            {!busy && <label className="attachment-picker">
              <Icon name="attach" /> <span>Выбрать файлы</span>
              <input type="file" multiple accept="image/*,audio/*,video/*" onChange={selectFiles} />
            </label>}
            {files.length > 0 && <ul>
              {files.map((file, index) => <li key={index}>
                <span>{file.name}</span>
                <button type="button" disabled={busy} onClick={() => setFiles(current => current.filter((_, n) => n !== index))} aria-label={`Убрать ${file.name}`}>×</button>
              </li>)}
            </ul>}
            {error && <p className="error" role="alert">{error}</p>}
            {busy && <p className="muted" role="status">{createdId ? "Загружаем файлы…" : "Отправляем заявку…"}</p>}
            {files.length > 0 && <button className="btn" disabled={busy} onClick={() => submitRequest(true)}>
              {createdId ? "Повторить загрузку" : "Отправить с файлами"}
            </button>}
            <button className={files.length ? "btn ghost" : "btn"} disabled={busy} onClick={() => submitRequest(false)}>
              {createdId ? "Открыть заявку" : "Отправить без файлов"}
            </button>
            {!createdId && <Back onClick={() => {
              if (busy) return;
              setError("");
              setAttachmentStep(null);
            }} />}
          </section>
        )}
      </div>
      <form hidden={Boolean(attachmentStep)} className="composer field" onSubmit={send}>
        <label className="car-choice">
          <Icon name="car" />
          <span>{selectedCar ? selectedCar.brand + " " + selectedCar.model : "Автомобиль"}</span>
          <Icon name="down" />
          <select disabled={busy} aria-label="Автомобиль" value={carId} onChange={e => {
            if (e.target.value === "add") {
              beforeAdd.current = new Set(cars?.map(car => car.id));
              navigate("/garage", { state: { fromChat: true } });
            } else {
              beforeAdd.current = null;
              setSelectedId(e.target.value);
            }
          }}>
            <option value="" disabled>Выберите автомобиль</option>
            {cars?.map(car => <option key={car.id} value={car.id}>{car.brand} {car.model}, {car.year}</option>)}
            <option value="add">Добавить автомобиль</option>
          </select>
        </label>
        <textarea ref={input} rows={1} value={text} readOnly={busy}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer:fine)").matches) {
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }
          }}
          aria-label="Сообщение" placeholder="Опишите симптомы…" />
        <button className="btn" aria-label="Отправить" disabled={busy || !text.trim()}><Icon name="send" /></button>
      </form>
    </>
  );
}

function RequestDetail({ user }) {
  const { id } = useParams();
  const { data: item, error: loadError } = useQuery(`/api/requests/${id}`);
  const { data: shops } = useQuery("/api/workshops", user.role === "operator");
  const [error, setError] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [total, setTotal] = useState("");
  const [report, setReport] = useState("");
  const [extra, setExtra] = useState({ title: "", reason: "", price: "" });
  async function act(path, body) {
    setError("");
    const token = getToken();
    try {
      const next = await api(path, { method: "POST", body: body instanceof FormData ? body : JSON.stringify(body || {}) });
      if (token === getToken()) cacheRequest(next);
    } catch (err) { setError(err.message); }
  }

  async function openMedia(mediaId) {
    const response = await fetch(mediaUrl(mediaId), { headers: { Authorization: `Bearer ${getToken()}` } });
    const blob = await response.blob();
    window.open(URL.createObjectURL(blob), "_blank");
  }

  if (!item) return <p className="hint">{loadError || "Загрузка…"}</p>;
  const extrasSum = item.extras.filter((row) => row.status === "approved").reduce((sum, row) => sum + row.price, 0);

  return (
    <>
      <div className="detail-head">

        <span className="badge">{STATUS[item.status] || item.status}</span>
      </div>
      <h1>{item.title}</h1>
      <p className="request-symptoms">{item.symptoms}</p>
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
          {shops?.map((shop) => <button key={shop.id} className="btn ghost" onClick={() => act(`/api/requests/${item.id}/assign`, { workshopId: shop.id })}>Направить в {shop.name}</button>)}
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
  const { section } = useParams();
  const panel = section === "settings" ? "Настройки" : section === "details" ? "Личные данные" : "";
  const key = "repair-hints:" + user.login;
  const [hints, setHints] = useState(() => localStorage.getItem(key) !== "off");
  const name = user.name || user.login || "Пользователь";
  const avatar = <span className="avatar">{name[0].toUpperCase()}</span>;
  return (
    <div className="account">
      <h1>
        {panel || "Профиль"}
      </h1>
      {!panel && <>
        <button className="card profile" onClick={() => navigate("/profile/details")}>
          {avatar}
          <span><strong>{name}</strong><small>{user.phone || user.login}</small></span>
        </button>
        {user.role === "client" && <div className="card">
          <button onClick={() => navigate("/garage")}><Icon name="car" />Мои автомобили</button>
        </div>}
        <div className="card">
          <button onClick={() => navigate("/profile/settings")}>
            <Icon name="settings" /><span>Настройки<small>Подсказки в чате</small></span>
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
        <span className="preference-switch">
          <input type="checkbox" role="switch" checked={hints} onChange={event => {
            const enabled = event.target.checked;
            localStorage.setItem(key, enabled ? "on" : "off");
            setHints(enabled);
          }} />
          <span className="preference-track" aria-hidden="true" />
        </span>
      </label>}
    </div>
  );
}

export default function App() {
  const { user, setUser, ready } = useSession();
  const navigate = useNavigate();
  const logout = () => { setToken(""); setUser(null); navigate("/"); };
  useEffect(() => {
    if (!user) return;
    prefetch("/api/requests");
    prefetch(user.role === "client" ? "/api/cars" : "/api/workshops");
  }, [user]);
  const authed = useMemo(() => Boolean(user), [user]);
  if (!ready) return <div className="page"><div className="phone"><div className="screen">Загрузка…</div></div></div>;
  if (!authed) return <AuthScreen onAuth={setUser} />;
  return (
    <Shell user={user}>
      <Routes>
        <Route path="/" element={<StaffHome user={user} />} />
        <Route path="/garage" element={<Garage user={user} />} />
        <Route path="/requests" element={<Requests />} />
        <Route path="/requests/:id" element={<RequestDetail user={user} />} />
        <Route path="/new" element={<Navigate to="/" replace />} />
        <Route path="/profile/:section?" element={<Profile user={user} onLogout={logout} />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Shell>
  );
}
