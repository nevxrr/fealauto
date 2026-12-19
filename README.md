# FEAL EXPERT

MVP платформы прозрачного ремонта: клиент описывает симптомы, заявка проходит смету, допработы, приёмку и пилотную оплату.

## Что где работает

- Интерфейс: React, публикация на GitHub Pages.
- API и SQLite: Windows-ноутбук, каталог `C:\feal-mvp`.
- Ключ модели лежит только в `C:\feal-mvp\.env` и в браузер не попадает.

## Демо-входы

- Клиент: `demo` / `demo123`
- Мастер: `master` / `master123`
- Оператор: `operator` / `operator123`

## Локальный запуск

```bash
cd server && npm install && npm start
cd web && npm install && npm run dev
```

API по умолчанию слушает порт `8788`. Для Pages сборка использует `VITE_API_URL`.
