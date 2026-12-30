const $ = (id) => document.getElementById(id);
const say = (s) => { $('status').textContent = s; };
let W, H, FPS, scale;
const RATE = 48000, VOICE = 'am_michael', SPEED = 1.1;
let matchups, stage, muxLib, tts, url;

// yield without the slow-down that timers get in background tabs
const pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });

function captions(text, start, dur) {
  const groups = [];
  let cur = [];
  for (const w of text.split(' ')) {
    cur.push(w);
    if (cur.length === 3 || cur.join(' ').length >= 13 || /[,.?!]$/.test(w)) { groups.push(cur.join(' ')); cur = []; }
  }
  if (cur.length) groups.push(cur.join(' '));
  const total = groups.reduce((n, g) => n + g.length + 1, 0);
  let t = start;
  return groups.map((g) => { const c = [t, g.replace(/[.,]+$/, '')]; t += dur * (g.length + 1) / total; return c; });
}

async function voiceover(lines) {
  if (!tts) {
    say('Downloading the voice (first time only, about 90 MB)...');
    const { KokoroTTS } = await import('kokoro-js');
    tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm' });
  }
  const parts = [], meta = [], caps = [];
  let t = 0, sr = 24000;
  for (let i = 0; i < lines.length; i++) {
    say(`Recording voice ${i + 1}/${lines.length}...`);
    await new Promise((r) => setTimeout(r, 30));
    const out = await tts.generate(lines[i], { voice: VOICE, speed: SPEED });
    sr = out.sampling_rate;
    const s = out.audio, gap = Math.round(0.25 * sr), dur = s.length / sr;
    caps.push(...captions(lines[i], t, dur));
    meta.push({ start: t, end: t + dur + gap / sr });
    parts.push(s, new Float32Array(gap));
    t += dur + gap / sr;
  }
  const duration = t + 0.4;
  meta[meta.length - 1].end = duration + 1;
  // join, resample to 48 kHz and bring the level up
  const mono = new Float32Array(Math.ceil(duration * sr));
  let at = 0;
  for (const p of parts) { mono.set(p, at); at += p.length; }
  const off = new OfflineAudioContext(1, Math.ceil(duration * RATE), RATE);
  const buf = off.createBuffer(1, mono.length, sr);
  buf.copyToChannel(mono, 0);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < pcm.length; i++) pcm[i] *= 0.89 / peak;
  return { pcm, lines: meta, captions: caps, duration };
}

async function pickCodecs() {
  if (!('VideoEncoder' in window) || !('AudioEncoder' in window)) throw new Error('Please open this page in a recent Chrome or Edge.');
  const video = { codec: 'avc1.640028', width: W, height: H, bitrate: 8_000_000, framerate: FPS };
  if (!(await VideoEncoder.isConfigSupported(video)).supported) throw new Error('This browser cannot make MP4 video. Try Chrome or Edge.');
  const audio = { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 1, bitrate: 128_000 };
  if ((await AudioEncoder.isConfigSupported(audio)).supported) return { video, audio, name: 'aac' };
  return { video, audio: { ...audio, codec: 'opus' }, name: 'opus' };
}

async function encode(job) {
  const { Muxer, ArrayBufferTarget } = muxLib;
  const codecs = await pickCodecs();
  const muxer = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory',
    video: { codec: 'avc', width: W, height: H, frameRate: FPS },
    audio: { codec: codecs.name, sampleRate: RATE, numberOfChannels: 1 } });
  let failed = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { failed = e; } });
  const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { failed = e; } });
  venc.configure(codecs.video);
  aenc.configure(codecs.audio);

  stage.setQuality(scale);
  const view = $('view'), g = view.getContext('2d');
  view.width = W; view.height = H; view.hidden = false;
  stage.load(job);
  const frames = Math.floor(job.duration * FPS);
  const started = performance.now();
  for (let n = 0; n < frames; n++) {
    if (failed) throw failed;
    const t = n / FPS;
    g.drawImage(stage.renderAt(t), 0, 0, W, H);
    const cap = job.captions.filter((c) => t >= c[0]).pop();
    if (cap) {
      g.font = `700 ${Math.round(W * 0.064)}px Cap, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top';
      g.lineJoin = 'round'; g.lineWidth = W * 0.0065; g.strokeStyle = 'rgba(0,0,0,.55)';
      g.strokeText(cap[1], W / 2, H * 0.756); g.fillStyle = '#fff'; g.fillText(cap[1], W / 2, H * 0.756);
    }
    const frame = new VideoFrame(view, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS) });
    venc.encode(frame, { keyFrame: n % (FPS * 2) === 0 });
    frame.close();
    while (venc.encodeQueueSize > 4) await pause();
    if (n % 5 === 0) {
      const left = n > 30 ? Math.ceil((performance.now() - started) / n * (frames - n) / 60000) : 0;
      say(`Drawing ${Math.round(100 * n / frames)}%` + (left ? `, about ${left} min left` : ''));
      await pause();
    }
  }
  for (let i = 0; i < job.pcm.length; i += RATE) {
    const chunk = job.pcm.slice(i, i + RATE);
    const data = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: chunk.length,
      numberOfChannels: 1, timestamp: Math.round(i / RATE * 1e6), data: chunk });
    aenc.encode(data); data.close();
  }
  await venc.flush(); await aenc.flush();
  if (failed) throw failed;
  muxer.finalize();
  view.hidden = true;
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

$('make').onclick = async () => {
  const m = matchups.find((x) => x.id === $('pick').value);
  [W, H, FPS, scale] = $('quality').value === 'fast' ? [720, 1280, 24, 0.75] : [1080, 1920, 30, 1];
  $('make').disabled = $('pick').disabled = $('quality').disabled = true;
  for (const id of ['result', 'save', 'caption']) $(id).hidden = true;
  try {
    await pickCodecs();
    const voice = await voiceover(m.lines);
    const blob = await encode({ ...m, ...voice });
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    $('result').src = url; $('save').href = url; $('save').download = `${m.id}.mp4`;
    $('caption').value = `${m.title} #shorts #history #didyouknow`;
    for (const id of ['result', 'save', 'caption']) $(id).hidden = false;
    say('Done. Watch it, then download and post it.');
  } catch (e) {
    console.error(e);
    $('view').hidden = true;
    say('Error: ' + (e.message || e));
  }
  $('make').disabled = $('pick').disabled = $('quality').disabled = false;
};

try {
  matchups = await (await fetch('./matchups.json')).json();
  for (const m of matchups) $('pick').add(new Option(m.title, m.id));
  const font = new FontFace('Cap', 'url(https://cdn.jsdelivr.net/npm/@fontsource/montserrat@5.1.0/files/montserrat-latin-700-normal.woff2)', { weight: '700' });
  await font.load().then((f) => document.fonts.add(f)).catch(() => {});
  [stage, muxLib] = await Promise.all([import('./engine/stage.js'), import('mp4-muxer')]);
  $('make').disabled = false;
  say('Pick a video, then press Make video.');
} catch (e) {
  console.error(e);
  say('Could not load: ' + (e.message || e));
}
