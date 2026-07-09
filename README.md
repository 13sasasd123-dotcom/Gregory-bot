# Тестовий Discord бот

Простий бот, який перевіряє, чи правильно працює токен, і має тестову команду `/ping`.

## Як запустити локально

1. Встанови [Node.js](https://nodejs.org) (версія 18 або новіша).
2. Розпакуй архів у будь-яку папку.
3. Відкрий термінал у цій папці та виконай:
   ```
   npm install
   ```
4. Перейменуй файл `.env.example` на `.env` і встав свої дані:
   - `DISCORD_TOKEN` — токен бота (Discord Developer Portal → Bot → Reset Token)
   - `CLIENT_ID` — Application ID (Discord Developer Portal → General Information)
5. Запусти бота:
   ```
   npm start
   ```
6. Якщо все правильно — у консолі з'явиться:
   ```
   ✅ Бот увійшов як ІмʼяБота#1234
   ✅ Токен працює правильно!
   ✅ Команди успішно зареєстровано!
   ```
7. На сервері напиши `/ping` — бот має відповісти `🏓 Понг!`.

## Як запросити бота на сервер

Перейди за посиланням (заміни YOUR_CLIENT_ID на свій Application ID):

```
https://discord.com/api/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=2147483648&scope=bot%20applications.commands
```

## Хостинг

Цей бот готовий до заливки на:
- **Railway** — просто підключи GitHub-репозиторій
- **Render** — вибери "Background Worker" тип сервісу
- **Oracle Cloud Free Tier** — заливаєш на VM і запускаєш через `pm2` або `screen`

⚠️ Нікому не показуй свій `.env` файл і токен — якщо токен "злили", одразу зроби Reset Token у Developer Portal.
