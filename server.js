// Сервер бронирования билетов Diagn0z с отправкой билета на почту.
// Запуск: npm i express nodemailer && SMTP_HOST=... SMTP_USER=... SMTP_PASS=... node server.js
const express = require("express");
const nodemailer = require("nodemailer");
const fs = require("fs");
const crypto = require("crypto");

const TOTAL = 60, MAX_PER = 4, FILE = "./bookings.json";
const app = express();
app.use(express.json());
app.use(express.static("public")); // сюда положите страницу сайта

const mail = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: +(process.env.SMTP_PORT || 465),
  secure: true,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

const load = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : []);
const save = (d) => fs.writeFileSync(FILE, JSON.stringify(d, null, 2));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

app.get("/api/left", (_, res) => {
  res.json({ left: TOTAL - load().reduce((s, b) => s + b.qty, 0) });
});

app.post("/api/book", async (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 60);
  const email = String(req.body.email || "").trim().slice(0, 100);
  const qty = Number(req.body.qty);
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !(qty >= 1 && qty <= MAX_PER))
    return res.status(400).json({ error: "Проверьте имя, почту и количество" });

  // Node однопоточный: проверка и запись идут без гонки
  const all = load();
  if (all.reduce((s, b) => s + b.qty, 0) + qty > TOTAL)
    return res.status(409).json({ error: "Билетов не осталось" });

  const code = crypto.randomBytes(4).toString("hex").toUpperCase();
  all.push({ code, name, email, qty, at: Date.now() });
  save(all);

  try {
    await mail.sendMail({
      from: process.env.SMTP_USER,
      to: email,
      subject: "Ваш билет на концерт Diagn0z",
      html: `<h2>Концерт Diagn0z</h2>
        <p>${esc(name)}, вы идёте! Билетов: <b>${qty}</b></p>
        <p>15 декабря, 18:00</p>
        <p style="font-size:28px;letter-spacing:4px"><b>${code}</b></p>
        <p>Покажите этот код на входе.</p>`,
    });
  } catch (e) {
    console.error("mail error", e);
    return res.status(502).json({ error: "Бронь сохранена, но письмо не ушло", code });
  }
  res.json({ ok: true, code });
});

app.listen(process.env.PORT || 3000, () => console.log("http://localhost:3000"));
