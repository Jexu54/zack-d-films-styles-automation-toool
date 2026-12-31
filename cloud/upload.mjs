// Posts a finished video.  node upload.mjs <youtube|instagram> <video-id> <file.mp4>
// Keys come from GitHub secrets. A platform with no keys is skipped.
import fs from 'node:fs';
import path from 'node:path';

const [platform, id, file] = process.argv.slice(2);
const list = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '..', 'matchups.json'), 'utf8'));
const video = list.find((v) => v.id === id);
if (!video) throw new Error(`No video called ${id} in matchups.json`);
// AI videos reuse the title of the video they copy, so use their own opening question
const title = (id.startsWith('ai-') ? video.lines[0] : video.title).slice(0, 100);
const caption = `${title}\n\n#shorts #history #armor`;

async function call(url, options) {
  const res = await fetch(url, options);
  const text = await res.text();
  if (!res.ok) throw new Error(`${new URL(url).host} said ${res.status}: ${text.slice(0, 400)}`);
  return { headers: res.headers, body: text ? JSON.parse(text) : {} };
}

function keys(...names) {
  const found = names.map((n) => (process.env[n] || '').trim());
  if (found.every(Boolean)) return found;
  console.log(`Skipping ${platform}: add the secrets ${names.join(', ')}`);
  process.exit(0);
}

async function youtube() {
  const [client_id, client_secret, refresh_token] = keys('YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN');
  const { body: auth } = await call('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: 'refresh_token' }),
  });
  const data = fs.readFileSync(file);
  const session = await call('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${auth.access_token}`,
      'content-type': 'application/json',
      'x-upload-content-type': 'video/mp4',
      'x-upload-content-length': String(data.length),
    },
    body: JSON.stringify({
      snippet: { title, description: caption, categoryId: '27' },
      status: { privacyStatus: 'public', selfDeclaredMadeForKids: false },
    }),
  });
  const { body } = await call(session.headers.get('location'), {
    method: 'PUT',
    headers: { 'content-type': 'video/mp4' },
    body: data,
  });
  console.log(`YouTube: https://youtube.com/shorts/${body.id} (${body.status?.privacyStatus})`);
}

async function instagram() {
  const [user, token] = keys('IG_USER_ID', 'IG_ACCESS_TOKEN');
  const api = 'https://graph.facebook.com/v25.0';
  const headers = { authorization: `Bearer ${token}` };
  const { body: box } = await call(`${api}/${user}/media`, {
    method: 'POST',
    headers,
    body: new URLSearchParams({ media_type: 'REELS', upload_type: 'resumable', caption }),
  });
  const data = fs.readFileSync(file);
  await call(`https://rupload.facebook.com/ig-api-upload/v25.0/${box.id}`, {
    method: 'POST',
    headers: { authorization: `OAuth ${token}`, offset: '0', file_size: String(data.length) },
    body: data,
  });
  for (let i = 0; ; i++) {
    const { body } = await call(`${api}/${box.id}?fields=status_code,status`, { headers });
    if (body.status_code === 'FINISHED') break;
    if (body.status_code !== 'IN_PROGRESS' || i === 60) throw new Error(`Instagram processing: ${body.status_code} ${body.status || ''}`);
    await new Promise((r) => setTimeout(r, 10_000));
  }
  const { body } = await call(`${api}/${user}/media_publish`, {
    method: 'POST',
    headers,
    body: new URLSearchParams({ creation_id: box.id }),
  });
  console.log(`Instagram: posted ${body.id}`);
}

const post = { youtube, instagram }[platform];
if (!post) throw new Error(`Unknown platform ${platform}`);
await post();
