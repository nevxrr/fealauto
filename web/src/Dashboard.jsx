import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, apiBase, getToken } from "./api";
import { ArrowUpRight, Camera, ChevronRight, ClipboardCheck, Droplets, Gauge, Plus, Wrench, X } from "lucide-react";
import { useQuery, updateQuery } from "./queries";
import volvo from "./volvo.png";
import coveredCar from "./covered-car.webp";

const liquids = ["Моторное масло", "Масло в коробке", "Тормозная жидкость", "Антифриз", "Жидкость ГУР"];
const completed = ["accepted_by_client", "paid"];
const km = value => Number(value).toLocaleString("ru-RU") + " км";
// Prefer the middle of the photo, avoiding transparent edges and bright reflections.
function vehicleColor(image) {
  const size = 40;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return "";
  context.drawImage(image, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  const channels = [0, 0, 0];
  let total = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      const [r, g, b, alpha] = data.subarray(offset, offset + 4);
      const distance = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.53);
      if (alpha < 200 || distance > 0.43) continue;
      const light = (r + g + b) / 3;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      const weight = (1 - distance / 0.43) * (1 + chroma / 28) *
        Math.max(0.13, 1 - Math.abs(light - 110) / 135);
      channels[0] += r * weight;
      channels[1] += g * weight;
      channels[2] += b * weight;
      total += weight;
    }
  }
  if (!total) return "";
  const rgb = channels.map(value => value / total);
  const light = rgb.reduce((sum, value) => sum + value, 0) / 3;
  const lifted = Math.max(91, light);
  return `rgb(${rgb.map(value => Math.round(Math.min(255, lifted + (value - light) * 1.2))).join(" ")})`;
}

function Vehicle({ car, requests, onColor }) {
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
        {picture && <img key={picture} src={picture} alt={photo ? "Фото автомобиля" : "Иллюстрация Volvo XC70"}
          onLoad={event => {
            try { onColor(car.id, vehicleColor(event.currentTarget)); }
            catch { onColor(car.id, ""); }
          }} />}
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
  const indicator = useRef(null);
  const addDialog = useRef(null);
  const [formOpen, setFormOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [colors, setColors] = useState({});
  function updateColor(id, color) {
    setColors(previous => previous[id] === color ? previous : { ...previous, [id]: color });
  }
  const current = cars?.find(car => String(car.id) === selectedId) || cars?.[0];
  const hour = new Date().getHours();
  const greeting = hour < 6 ? "Доброй ночи" : hour < 12 ? "Доброе утро" : hour < 18 ? "Добрый день" : "Добрый вечер";
  const index = adding ? cars?.length : cars?.indexOf(current);
  useLayoutEffect(() => {
    const node = track.current;
    if (!node) return;
    const align = () => {
      node.scrollLeft = index * node.getBoundingClientRect().width;
      indicator.current?.style.setProperty("--pager-start", index);
      indicator.current?.style.setProperty("--pager-end", index);
    };
    align();
    window.addEventListener("resize", align);
    return () => window.removeEventListener("resize", align);
  }, [index]);
  function scrollToSlide(i) {
    track.current.scrollTo({ left: i * track.current.getBoundingClientRect().width, behavior: "smooth" });
  }
  const glow = !adding && current ? colors[current.id] : "";
  return <div className="dashboard" style={glow ? { "--vehicle-glow": glow } : undefined}>
    <h1>{greeting}, {user.name?.split(" ")[0] || user.login}!</h1>
    <div className="dashboard-grid">
      <section>
        {cars ? <>
          <div className="carousel" ref={track} onScroll={event => {
            const node = event.currentTarget;
            const width = node.getBoundingClientRect().width;
            const position = Math.min(cars.length, Math.max(0, node.scrollLeft / width));
            const start = Math.floor(position);
            const fraction = position - start;
            indicator.current?.style.setProperty("--pager-start", start + Math.max(0, fraction * 2 - 1));
            indicator.current?.style.setProperty("--pager-end", start + Math.min(1, fraction * 2));
            const slide = Math.round(position);
            if (Math.abs(node.scrollLeft - slide * width) > 1) return;
            setAdding(slide === cars.length);
            if (cars[slide]) selectCar(String(cars[slide].id));
          }}>
            {cars.map((car, i) => <article key={car.id} inert={index === i ? undefined : ""}>
              <Vehicle car={car} requests={requests} onColor={updateColor} />
            </article>)}
            <article className="add-vehicle-slide" inert={adding || !cars.length ? undefined : ""}>
              <h2>Добавить автомобиль</h2>
              <p>Нажмите на машину, чтобы добавить её</p>
              <button type="button" className="add-vehicle" aria-label="Добавить автомобиль" onClick={() => {
                setFormOpen(true);
                addDialog.current.showModal();
              }}>
                <img src={coveredCar} alt="" draggable={false} />
                <span aria-hidden="true"><Plus size={28} strokeWidth={2} /></span>
              </button>
            </article>
          </div>
          {cars.length > 0 && <div className="pager">
            <span className="pager-indicator" ref={indicator} aria-hidden="true" />
            {cars.map((car, i) => <button key={car.id} aria-label={car.brand + " " + car.model} aria-current={index === i} onClick={() => scrollToSlide(i)} />)}
            <button aria-label="Слайд добавления автомобиля" aria-current={adding} onClick={() => scrollToSlide(cars.length)} />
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
    <dialog className="add-vehicle-dialog" ref={addDialog} aria-label="Добавить автомобиль" onClose={() => setFormOpen(false)}>
      <button type="button" className="dismiss" aria-label="Закрыть" onClick={() => addDialog.current.close()}><X /></button>
      {formOpen && addForm(car => {
        setAdding(false);
        selectCar(String(car.id));
        addDialog.current.close();
      })}
    </dialog>
  </div>;
}
