import { getRawSetting } from "./db.js";
import { bookingDateLabel } from "./schedule.js";

export async function sendTelegramMessage(token, chatId, message) {
  if (!token || !chatId) return { ok: false, error: "Notificações não configuradas." };
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message.slice(0, 3900),
        disable_web_page_preview: true,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      return { ok: false, error: data.description || "O Telegram recusou a mensagem." };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error?.message || error) };
  }
}

export async function notifyNewBooking(env, booking, origin) {
  const [token, chatId] = await Promise.all([
    getRawSetting(env, "telegram_token", ""),
    getRawSetting(env, "telegram_chat_id", ""),
  ]);
  if (!token || !chatId) return;

  const lines = [
    "Novo agendamento no site",
    "",
    `Cliente: ${booking.client_name}`,
    `WhatsApp: ${booking.client_phone}`,
    `Serviço: ${booking.service_name}`,
    `Data: ${bookingDateLabel(booking.date)} às ${booking.time}`,
    `Duração: ${booking.duration_min} min`,
    `Código: ${booking.code}`,
  ];
  if (booking.client_email) lines.push(`E-mail: ${booking.client_email}`);
  if (booking.notes) lines.push(`Observações: ${booking.notes}`);
  lines.push("", `Abra o painel: ${origin}/admin/`);

  await sendTelegramMessage(token, chatId, lines.join("\n"));
}

export async function testTelegram(token, chatId) {
  return sendTelegramMessage(
    token,
    chatId,
    "Tudo certo! As notificações de novos agendamentos do seu site chegarão aqui.",
  );
}
