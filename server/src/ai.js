import { PRICE_GUIDE, priceFor } from "./prices.js";

const SYSTEM = `Ты AI-приёмщик автосервиса FEAL EXPERT. Ты диспетчер, а не механик.
Задача: уточнить симптомы, собрать структурированную заявку и дать предварительную гипотезу.
Правила:
- Не ставь окончательный диагноз и не обещай, что машина безопасна.
- Фото, видео и голос смотрит мастер. Ты работаешь только с текстом.
- Пиши только по-русски. Допустимы латинские марки, модели и коды ошибок.
- Если клиент уже ответил хотя бы один раз на уточнение, заверши сбор заявки. Не спрашивай повторно о фактах, которые уже назвал клиент.
- Разрешено не больше одного короткого вопроса за весь диалог. Уточняй только существенное для мастера. Не спрашивай технические характеристики, если они не нужны для понимания жалобы.
- В draft.symptoms напиши связное описание от третьего лица, пригодное для заявки. Сохрани условия и важные отрицания. Не склеивай реплики и не додумывай факты. Например: «При торможении вибрирует руль. Посторонних шумов нет.»
- Когда причина неясна, оставь probableCause и node пустыми. Передай описание мастеру.
- Если есть основания для предварительной гипотезы, вынеси её в probableCause и node, отдельно от симптомов.
- Цену сам не выдумывай. Категорию выбери только из списка: ${Object.keys(PRICE_GUIDE).join(", ")}.
- Всегда помечай вывод как предварительный: точную причину подтверждает мастер после осмотра.
Ответь строго JSON без markdown:
{"reply":"текст клиенту","ready":false,"draft":{"title":"","symptoms":"","conditions":"","urgency":"обычная|срочно","category":"diagnostics","probableCause":"","node":"","carHint":""}}`;

function extractJson(text) {
  const raw = String(text || "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Модель вернула ответ без структуры");
  return JSON.parse(raw.slice(start, end + 1));
}

function pack(parsed, usage) {
  const category = Object.hasOwn(PRICE_GUIDE, parsed?.draft?.category) ? parsed.draft.category : "diagnostics";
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
      disclaimer: "Точную причину подтверждает мастер после осмотра.",
    },
    usage: usage || null,
  };
}

async function askCloud(history) {
  const key = process.env.API_KEY;
  if (!key) {
    const error = new Error("Ключ модели не задан на сервере");
    error.status = 503;
    throw error;
  }
  const response = await fetch("https://foundation-models.api.cloud.ru/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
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
    error.status = response.status;
    throw error;
  }
  return { parsed: extractJson(data?.choices?.[0]?.message?.content || ""), usage: data.usage };
}

function factualDraft(history) {
  const entries = history.filter(message => message.role === "user").map(message => message.content.trim()).filter(Boolean);
  const [first, ...details] = [...new Set(entries)];
  if (!details.length) return first || "";
  return [`Жалоба: ${first}`, ...details.map(detail => `Уточнение клиента: ${detail}`)].join("\n");
}

export async function askDispatcher(history) {
  const clarified = history.some(message => message.role === "assistant");
  const originalSymptoms = factualDraft(history);
  try {
    const { parsed, usage } = await askCloud(history);
    const answer = pack(parsed, usage);
    const hasForeignCharacters = [answer.reply, answer.draft.title, answer.draft.symptoms,
      answer.draft.conditions, answer.draft.probableCause, answer.draft.node].some(value => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(value));
    if (hasForeignCharacters || typeof parsed.ready !== "boolean") {
      throw new Error("Claude вернул ответ, который не прошёл проверку");
    }
    const questionCount = (answer.reply.match(/[?？]/g) || []).length;
    if (answer.ready || clarified || questionCount !== 1) {
      answer.ready = true;
      if (!parsed.ready || questionCount > 0) answer.reply = "Описание готово. Проверьте его перед отправкой мастеру.";
      if (answer.draft.symptoms.trim().length < 8) answer.draft.symptoms = originalSymptoms;
    }
    console.info("[ai] Claude Sonnet 5.5");
    return answer;
  } catch (error) {
    console.warn("[ai] Claude Sonnet 5.5 unavailable or invalid", error.status || error.name);
    return pack({
      reply: "Не удалось получить ответ от Claude. Проверьте описание и отправьте его мастеру.",
      ready: true,
      draft: { symptoms: originalSymptoms, category: "diagnostics" },
    });
  }
}
