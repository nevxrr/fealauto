export const PRICE_GUIDE = {
  diagnostics: { label: "Диагностика", min: 1500, max: 4500 },
  maintenance: { label: "Плановое ТО", min: 3500, max: 14000 },
  brakes: { label: "Тормозная система", min: 4000, max: 22000 },
  suspension: { label: "Подвеска и рулевое", min: 5000, max: 28000 },
  engine: { label: "Двигатель", min: 8000, max: 70000 },
  transmission: { label: "Трансмиссия", min: 7000, max: 55000 },
  electrical: { label: "Электрика", min: 2000, max: 18000 },
  cooling: { label: "Охлаждение", min: 3000, max: 20000 },
  climate: { label: "Климат", min: 2500, max: 24000 },
  body: { label: "Кузов и стёкла", min: 3000, max: 40000 },
  other: { label: "Другая работа", min: 2000, max: 25000 },
};

export function priceFor(category) {
  return PRICE_GUIDE[category] || PRICE_GUIDE.other;
}

export function formatPrice(category) {
  const item = priceFor(category);
  return `${item.min.toLocaleString("ru-RU")}–${item.max.toLocaleString("ru-RU")} ₽`;
}
