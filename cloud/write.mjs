// Asks Groq for a new script and adds it to matchups.json (only on the computer running this).
// Prints the new video's id. The key comes from the GROQ_API_KEY secret, never from a file.
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve(import.meta.dirname, '..', 'matchups.json');
const list = JSON.parse(fs.readFileSync(file, 'utf8'));
const key = (process.env.GROQ_API_KEY || '').trim();
if (!key) throw new Error('No GROQ_API_KEY secret. Add it in Settings > Secrets and variables > Actions.');

// keep armor, weapon and outcome from a written one, because the 3D scenes depend on them
const base = list[Math.floor(Math.random() * list.length)];
const prompt = `Write a new voiceover for a 3D cartoon short: "${base.title}"
The animation shows armor "${base.armor}" hit by weapon "${base.weapon}", and the result is "${base.outcome}" (stops = armor wins, bruise = holds but hurts, through = weapon gets in).
Reply as JSON: {"lines": [exactly 14 strings]}. Each line is one spoken sentence of 6 to 16 words in simple English.
Order: a hook question, what the armor is, what it was good at, the weapon, a common belief, a "But" twist, then the impact step by step, then a payoff that answers the hook.
Use only well established historical facts. No gore.
Follow the same beats as this example, but with new wording:
${JSON.stringify(base.lines)}`;

async function ask() {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'openai/gpt-oss-120b',
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`Groq said ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const { lines } = JSON.parse((await res.json()).choices[0].message.content);
  const good = Array.isArray(lines) && lines.length === 14 &&
    lines.every((l) => typeof l === 'string' && l.trim() && l.trim().split(/\s+/).length <= 18);
  if (!good) throw new Error('The script did not have 14 short lines.');
  return lines.map((l) => l.trim());
}

let lines;
for (let attempt = 1; !lines; attempt++) {
  try {
    lines = await ask();
  } catch (e) {
    console.error(`Try ${attempt}: ${e.message}`);
    if (attempt === 3) process.exit(1);
    await new Promise((r) => setTimeout(r, 20_000));
  }
}
const id = 'ai-' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
list.push({ ...base, id, lines });
fs.writeFileSync(file, JSON.stringify(list, null, 1) + '\n');
console.error(lines.join('\n'));
console.log(id);
