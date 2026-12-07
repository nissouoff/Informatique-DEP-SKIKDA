const TOKEN = process.env.TELEGRAM_TOKEN;
const CHAT = '-1003924224071';
const REMINDER_ID = 2568;

const correction = `✅ <b>Bug fixed / Bug corrigé</b>

🇬🇧 A bug caused a false reminder about a Computer Architecture micro-quiz (TP) on 8 December. For Group 4, the micro-quiz actually took place on Sunday 6 December 2026 at 14:00 in Room 21. The erroneous messages have been removed. We apologize for the confusion.

🇫🇷 Un bug a provoqué un faux rappel concernant une micro-interrogation (TP) d'Architecture des ordinateurs le 8 décembre. Pour le groupe 4, cette micro-interrogation a bien eu lieu le dimanche 6 décembre 2026 à 14h00, salle 21. Les messages erronés ont été supprimés. Nous vous prions de nous excuser pour la confusion.`;

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

const deleted = await tg('deleteMessage', {
  chat_id: CHAT,
  message_id: REMINDER_ID
});
console.log(
  `Suppression du rappel ${REMINDER_ID} :`,
  deleted.ok ? 'OK' : `échec -> ${deleted.description}`
);

const sent = await tg('sendMessage', {
  chat_id: CHAT,
  text: correction,
  parse_mode: 'HTML',
  disable_web_page_preview: true
});
if (!sent.ok) {
  console.error('Envoi du message de correction impossible :', sent.description);
  process.exit(1);
}
console.log('Message de correction envoyé, message_id =', sent.result.message_id);
