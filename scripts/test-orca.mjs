const key = process.env.OPENROUTER_API_KEY;
const base = 'https://api.orcarouter.ai/v1';
const model = 'z-ai/glm-5.3-flash-free';

async function call(body) {
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`
    },
    body: JSON.stringify(body)
  });
  const text = await res.text();
  return { status: res.status, text };
}

const text = await call({
  model,
  messages: [
    { role: 'user', content: 'Réponds uniquement par le mot OK.' }
  ],
  max_tokens: 20
});
console.log('TEXT status =', text.status);
console.log('TEXT body =', text.text.slice(0, 600));

// Petit PNG 1x1 transparent pour vérifier l'entrée image.
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const vision = await call({
  model,
  messages: [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Décris cette image en un mot.' },
        {
          type: 'image_url',
          image_url: { url: `data:image/png;base64,${png}` }
        }
      ]
    }
  ],
  max_tokens: 20
});
console.log('VISION status =', vision.status);
console.log('VISION body =', vision.text.slice(0, 600));
