export const STATUS = {
  submitted: "Новая",
  assigned: "Назначена",
  accepted: "Принята мастером",
  estimate_pending: "Смета на согласовании",
  estimate_rejected: "Смета отклонена",
  in_repair: "В ремонте",
  extra_pending: "Допработа на согласовании",
  ready: "Ждёт приёмки",
  accepted_by_client: "Принята, ждёт оплаты",
  paid: "Оплачена",
  disputed: "Спор",
};

export function money(value) {
  return `${Number(value || 0).toLocaleString("ru-RU")} ₽`;
}
