// Asks Groq for a new topic, script and scenes and adds it to matchups.json (only on the computer running this).
// Prints the new video's id. The key comes from the GROQ_API_KEY secret, never from a file.
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve(import.meta.dirname, '..', 'matchups.json');
const list = JSON.parse(fs.readFileSync(file, 'utf8'));
const key = (process.env.GROQ_API_KEY || '').trim();
if (!key) throw new Error('No GROQ_API_KEY secret. Add it in Settings > Secrets and variables > Actions.');

// titles of earlier videos, so the AI does not repeat a topic
const past = (process.env.PAST_TITLES || '').split('\n').filter(Boolean).slice(0, 100);

const prompt = `Invent one topic and write a 3D cartoon short in the style of "what happens if" explainer videos.
Topics: human body, survival, science, animals, space, history. No gore, nothing sexual, no medical advice.
Use only well established facts.
Do not reuse these topics: ${past.join(' | ') || 'none yet'}

Reply as JSON: {"title": string, "lines": [exactly 14 strings], "models": {name: [parts]}, "scenes": [exactly 14 scenes]}.
lines: spoken sentences of 6 to 16 words in simple English. Start with a hook question, end with the answer.
models: up to 8 objects you build from shapes, for example a shark, a planet or a heart.
 part = {"shape": box|sphere|cylinder|cone|torus|capsule, "size": [x,y,z], "pos": [x,y,z], "rot": [degrees x,y,z], "color": "#rrggbb", "metal": bool, "glow": bool}
 Units are metres, y is up, the ground is y = 0, and pos is the centre of the part. Use 4 to 20 parts so the object is recognisable.
scenes: scene i is shown while line i is spoken, and must show what that line says.
 scene = {"place": day|night|space|underwater|body|desert, "camera": wide|close|orbit|low|top, "items": [1 to 6 items]}
 item = {"model": a models name or "man", "pos": [x,y,z], "to": [x,y,z] (only if it moves), "scale": number, "turn": degrees,
 "anim": none|spin|bob|shake|grow|shrink|fall, "action" (man only): idle|walk|run|lie|wave|scared|point}
 "man" is a ready made person 1.8 m tall standing at y = 0. Do not let items overlap by accident.`;

async function ask() {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'openai/gpt-oss-120b',
      reasoning_effort: 'low',
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`Groq said ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const v = JSON.parse((await res.json()).choices[0].message.content);
  const good = typeof v.title === 'string' && v.title.trim() &&
    Array.isArray(v.lines) && v.lines.length === 14 &&
    v.lines.every((l) => typeof l === 'string' && l.trim() && l.trim().split(/\s+/).length <= 18) &&
    v.models && typeof v.models === 'object' &&
    Object.values(v.models).every(Array.isArray) &&
    Array.isArray(v.scenes) && v.scenes.length === 14 &&
    v.scenes.every((c) => Array.isArray(c?.items) && c.items.length &&
      c.items.every((i) => i?.model === 'man' || v.models[i?.model]?.length));
  if (!good) throw new Error('The reply did not have 14 lines and 14 usable scenes.');
  return { title: v.title.trim().slice(0, 90), lines: v.lines.map((l) => l.trim()), models: v.models, scenes: v.scenes };
}

let video;
for (let attempt = 1; !video; attempt++) {
  try {
    video = await ask();
  } catch (e) {
    console.error(`Try ${attempt}: ${e.message}`);
    if (attempt === 3) process.exit(1);
    await new Promise((r) => setTimeout(r, 65_000)); // free keys have a per-minute limit
  }
}
const id = 'ai-' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
list.push({ id, ...video });
fs.writeFileSync(file, JSON.stringify(list, null, 1) + '\n');
console.error([video.title, ...video.lines].join('\n'));
console.log(id);
