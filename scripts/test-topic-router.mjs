import axios from 'axios';
import { createClient } from '@libsql/client';
import {
  TOPIC_ROUTER_SYSTEM,
  buildTopicRouterPrompt,
  parseTopicRoute
} from '../topic-router.js';

const CHAT_ID = '-1005862366893';
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const result = await db.execute({
  sql: 'SELECT topic_id, name FROM group_topics WHERE chat_id = ? ORDER BY topic_id',
  args: [CHAT_ID]
});
const topics = result.rows.map((row) => ({
  topic_id: Number(row.topic_id),
  name: String(row.name)
}));
console.log('SUJETS', JSON.stringify(topics));

const samples = [
  "Examen de POO1 le 15 décembre 2026 à 9h00, salle 12. Présence obligatoire.",
  "L'emploi du temps du semestre 3 est disponible au niveau du département.",
  'Rattrapage de la matière Programmation Orientée Objet pour le groupe 1.',
  'Les notes du module Base de données sont affichées.',
  'Réunion générale de tous les étudiants de deuxième année demain à 10h.',
  'TP de Systèmes d’exploitation annulé cette semaine.'
];

for (const text of samples) {
  try {
    const { data } = await axios.post(
      'https://openrouter.ai/api/v1/chat/completions',
      {
        model: 'nvidia/nemotron-3.5-lightning:free',
        temperature: 0,
        messages: [
          { role: 'system', content: TOPIC_ROUTER_SYSTEM },
          {
            role: 'user',
            content: buildTopicRouterPrompt(text, topics)
          }
        ]
      },
      {
        headers: {
          authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          'content-type': 'application/json',
          'HTTP-Referer': 'https://depinfoskikda.com/',
          'X-Title': 'DepInfo Skikda'
        },
        timeout: 60000
      }
    );
    const raw = data?.choices?.[0]?.message?.content || '';
    const topic = parseTopicRoute(raw, topics);
    console.log(
      'TEST',
      JSON.stringify({ annonce: text, choix: topic?.name || 'General', brut: raw.trim().slice(0, 80) })
    );
  } catch (err) {
    console.log('TEST ERREUR', err.response?.status, err.response?.data?.error?.message || err.message);
  }
}
