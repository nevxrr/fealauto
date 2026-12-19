import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, apiBase, getToken } from "./api";
import { ArrowUpRight, Camera, ChevronRight, ClipboardCheck, Droplets, Gauge, Plus, Wrench, X } from "lucide-react";
import { useQuery, updateQuery } from "./queries";
import volvo from "./volvo.png";

const liquids = ["Моторное масло", "Масло в коробке", "Тормозная жидкость", "Антифриз", "Жидкость ГУР"];
const completed = ["accepted_by_client", "paid"];
const km = value => Number(value).toLocaleString("ru-RU") + " км";
function Vehicle({ car, requests }) {
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const [panel, setPanel] = useState("");
  const dialog = useRef(null);
  const navigate = useNavigate();
  useEffect(() => {
    if (!car.revision) return;
    const controller = new AbortController();
    let url;
    fetch(apiBase() + "/api/cars/" + car.id + "/photo?v=" + car.revision, {
      headers: { Authorization: "Bearer " + getToken() }, signal: controller.signal
    }).then(response => {
      if (!response.ok) throw new Error();
      return response.blob();
    }).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setPhoto(url);
    }).catch(() => { if (!controller.signal.aborted) setError("Не удалось загрузить фото"); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [car.id, car.revision]);
  useEffect(() => {
    if (panel) dialog.current.showModal();
  }, [panel]);

  async function save(changes) {
    if (saving) return;
    setSaving(true);
    const token = getToken();
    try {
      const updated = await api("/api/cars/" + car.id + "/details", {
        method: "POST", body: changes instanceof FormData ? changes : JSON.stringify(changes)
      });
      if (token !== getToken()) return;
      updateQuery("/api/cars", rows => rows.map(row => row.id === car.id ? updated : row));
      setError("");
      dialog.current?.close();
    } catch (err) {
      setError(err.message);
    } finally { setSaving(false); }
  }

  async function changePhoto(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    try {
      const image = await createImageBitmap(file);
      image.close();
      if (file.size > 12 * 1024 * 1024) return setError("Фото должно быть до 12 МБ");
      const data = new FormData();
      data.append("photo", file);
      await save(data);
    } catch {
      setError("Выберите изображение в формате JPG, PNG или WebP");
    }
  }

  const visits = requests?.filter(row => row.car_id === car.id && completed.includes(row.status));
  const notes = car.notes || [];
  const targets = car.targets || {};
  const mileage = car.mileage;
  function remaining(target) {
    if (target == null || mileage == null) return "Указать";
    return target <= mileage ? "Пора менять" : km(target - mileage);
  }
  const nearest = Object.values(targets).sort((a, b) => a - b)[0];
  const illustration = /volvo\s*xc\s*70/i.test(car.brand + car.model);
  const picture = photo || (illustration ? volvo : "");
  return <>
    <div className="vehicle">
      <h2>{car.brand} {car.model}</h2>
      <span className="plate">{car.plate || car.year}</span>
      <label className="car-picture">
        {picture && <img src={picture} alt={photo ? "Фото автомобиля" : "Иллюстрация Volvo XC70"} />}
        <span><Camera size={17} />{!picture && "Добавить фото"}</span>
        <input aria-label="Фото автомобиля" type="file" disabled={saving} accept="image/jpeg,image/png,image/webp" onChange={changePhoto} />
      </label>
    </div>
    {error && !panel && <p className="error">{error}</p>}
    <div className="metrics">
      <button onClick={() => setPanel("Пробег")}><Gauge /><span>Пробег</span><strong>{mileage == null ? "Указать" : km(mileage)}</strong></button>
      <button onClick={() => setPanel("Визиты в сервис")}><Wrench /><span>Визиты в сервис</span><strong>{visits?.length ?? "…"}</strong></button>
      <button onClick={() => setPanel("Рекомендации")}><ClipboardCheck /><span>Рекомендации</span><strong>{notes.length}</strong></button>
      <button onClick={() => setPanel("Замена жидкостей")}><Droplets /><span>До замены жидкостей</span><strong>{remaining(nearest)}</strong></button>
    </div>
    <dialog ref={dialog} onClose={() => setPanel("")} aria-label={panel}>
      <button className="dismiss" aria-label="Закрыть" onClick={() => dialog.current.close()}><X /></button>
      <h2>{panel}</h2>
      {panel === "Визиты в сервис" && <>
        {!visits?.length && <p>Завершённых визитов пока нет</p>}
        {visits?.map(row => <button className="btn ghost" key={row.id} onClick={() => navigate("/requests/" + row.id)}>{row.title}<ChevronRight /></button>)}
      </>}
      {panel === "Рекомендации" && <form className="vehicle-form" onSubmit={event => {
        event.preventDefault();
        save({ notes: event.target.notes.value.split("\n").map(line => line.trim()).filter(Boolean) });
      }}>
        <label>Рекомендации мастера, по одной на строку
          <textarea name="notes" rows="5" defaultValue={notes.join("\n")} placeholder="Добавьте рекомендации после визита" />
        </label>
        <button className="btn" disabled={saving}>Сохранить</button>
      </form>}
      {(panel === "Пробег" || panel === "Замена жидкостей") && <form className="vehicle-form" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const changes = { mileage: Number(fields.get("mileage")) };
        if (panel === "Замена жидкостей") {
          changes.targets = {};
          for (const name of liquids) {
            if (fields.get(name)) changes.targets[name] = Number(fields.get(name));
          }
        }
        save(changes);
      }}>
        <label>Текущий пробег, км<input required type="number" min="0" name="mileage" defaultValue={mileage} inputMode="numeric" /></label>
        {panel === "Замена жидкостей" && <>
          <p className="muted">Укажите пробег, при котором запланирована следующая замена каждой жидкости.</p>
          {liquids.map(name => <label key={name}>{name}
            <small>{targets[name] == null || mileage == null ? "Нет данных" : remaining(targets[name])}</small>
            <input type="number" min="0" inputMode="numeric" name={name} defaultValue={targets[name]} placeholder="Пробег замены, км" />
          </label>)}
        </>}
        <button className="btn" disabled={saving}>Сохранить</button>
      </form>}
      {error && <p className="error">{error}</p>}
    </dialog>
  </>;
}

export default function Dashboard({ user, selectedId, selectCar, addForm, renderRequest }) {
  const { data: cars, error } = useQuery("/api/cars");
  const { data: requests, error: requestError } = useQuery("/api/requests");
  const active = requests?.filter(row => row.status !== "paid");
  const navigate = useNavigate();
  const track = useRef(null);
  const [adding, setAdding] = useState(false);
  const current = cars?.find(car => String(car.id) === selectedId) || cars?.[0];
  const hour = new Date().getHours();
  const greeting = hour < 6 ? "Доброй ночи" : hour < 12 ? "Доброе утро" : hour < 18 ? "Добрый день" : "Добрый вечер";
  const index = adding ? cars?.length : cars?.indexOf(current);
  useLayoutEffect(() => {
    const node = track.current;
    if (!node) return;
    const align = () => { node.scrollLeft = index * node.clientWidth; };
    align();
    window.addEventListener("resize", align);
    return () => window.removeEventListener("resize", align);
  }, [index]);
  function scrollToSlide(i) {
    track.current.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });
  }
  return <div className="dashboard">
    <h1>{greeting}, {user.name?.split(" ")[0] || user.login}!</h1>
    <div className="dashboard-grid">
      <section>
        {cars ? <>
          <div className="carousel" ref={track} onScroll={event => {
            const node = event.currentTarget;
            const slide = Math.round(node.scrollLeft / node.clientWidth);
            if (Math.abs(node.scrollLeft - slide * node.clientWidth) > 1) return;
            setAdding(slide === cars.length);
            if (cars[slide]) selectCar(String(cars[slide].id));
          }}>
            {cars.map((car, i) => <article key={car.id} inert={index === i ? undefined : ""}>
              <Vehicle car={car} requests={requests} />
            </article>)}
            <article inert={adding || !cars.length ? undefined : ""}>{addForm(car => {
              setAdding(false);
              selectCar(String(car.id));
              track.current.scrollLeft = 0;
            })}</article>
          </div>
          {cars.length > 0 && <div className="pager">
            {cars.map((car, i) => <button key={car.id} aria-label={car.brand + " " + car.model} aria-current={index === i} onClick={() => scrollToSlide(i)} />)}
            <button aria-label="Добавить автомобиль" aria-current={adding} onClick={() => scrollToSlide(cars.length)}><Plus size={17} /></button>
          </div>}
        </> : <p>{error || "Загрузка…"}</p>}
      </section>
      <section className="booking">
        <button className="btn" onClick={() => navigate("/new")}>Записаться в сервис <ArrowUpRight /></button>
        <h2>Активные заявки</h2>
        {!active && <p>{requestError || "Загрузка…"}</p>}
        {active?.length === 0 && <div className="card empty">Сейчас нет активных заявок</div>}
        {active?.map(renderRequest)}
      </section>
    </div>
  </div>;
}
