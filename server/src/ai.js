import { PRICE_GUIDE, priceFor } from "./prices.js";

const SYSTEM = `Ты AI-приёмщик автосервиса FEAL EXPERT. Ты диспетчер, а не механик.
Задача: уточнить симптомы, собрать структурированную заявку и дать предварительную гипотезу.
Правила:
- Не ставь окончательный диагноз и не обещай, что машина безопасна.
- Фото, видео и голос смотрит мастер. Ты работаешь только с текстом.
- Если данных мало, задай один короткий уточняющий вопрос и не заполняй гипотезу как готовую.
- Когда данных достаточно, назови одну наиболее вероятную причину и узел, коротко объясни по словам клиента.
- Цену сам не выдумывай. Категорию выбери только из списка: ${Object.keys(PRICE_GUIDE).join(", ")}.
- Всегда помечай вывод как предварительный: точную причину подтверждает мастер после осмотра.
Ответь строго JSON без markdown:
{"reply":"текст клиенту","ready":false,"draft":{"title":"","symptoms":"","conditions":"","urgency":"обычная|срочно|можно ехать","category":"diagnostics","probableCause":"","node":"","carHint":""}}`;

function extractJson(text) {
  const raw = String(text || "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Модель вернула ответ без структуры");
  return JSON.parse(raw.slice(start, end + 1));
}

export async function askDispatcher(history) {
  const key = process.env.API_KEY;
  if (!key) {
    const error = new Error("Ключ модели не задан на сервере");
    error.status = 503;
    throw error;
  }
  const response = await fetch("https://foundation-models.api.cloud.ru/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "anthropic/claude-sonnet-5.5",
      max_tokens: 700,
      messages: [{ role: "system", content: SYSTEM }, ...history],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || `Модель сейчас недоступна (${response.status})`);
    error.status = 502;
    throw error;
  }
  const content = data?.choices?.[0]?.message?.content || "";
  const parsed = extractJson(content);
  const category = PRICE_GUIDE[parsed?.draft?.category] ? parsed.draft.category : "other";
  const price = priceFor(category);
  return {
    reply: String(parsed.reply || "").trim() || "Опишите, что происходит с автомобилем.",
    ready: Boolean(parsed.ready),
    draft: {
      title: String(parsed?.draft?.title || "Заявка на ремонт").slice(0, 120),
      symptoms: String(parsed?.draft?.symptoms || "").slice(0, 2000),
      conditions: String(parsed?.draft?.conditions || "").slice(0, 500),
      urgency: String(parsed?.draft?.urgency || "обычная").slice(0, 40),
      category,
      probableCause: String(parsed?.draft?.probableCause || "").slice(0, 500),
      node: String(parsed?.draft?.node || "").slice(0, 200),
      carHint: String(parsed?.draft?.carHint || "").slice(0, 200),
      priceMin: price.min,
      priceMax: price.max,
      priceLabel: `${price.min.toLocaleString("ru-RU")}–${price.max.toLocaleString("ru-RU")} ₽`,
      disclaimer: "Это предварительный вывод, не окончательно. Точную причину подтверждает мастер после осмотра.",
    },
    usage: data.usage || null,
  };
}
