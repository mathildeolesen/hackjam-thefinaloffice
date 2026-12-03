// Small ElevenLabs helper used for the trailer's voices and effects. Never prints the key.
// The key comes from the environment (ELEVENLABS_API_KEY), or from a .env file
// whose path is given in ELEVENLABS_ENV_FILE.
//   node elevenlabs.mjs info                      -> quota, models and voices
//   node elevenlabs.mjs tts <out.mp3> <voiceId> <modelId> <lang> <stability> <speed> <style> <text...>
//   node elevenlabs.mjs stt <file.mp3>            -> what a speech recogniser hears (to check a line or a mix)
//   node elevenlabs.mjs sfx <out.mp3> <seconds> <prompt...>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const envFile = process.env.ELEVENLABS_ENV_FILE;
const env = envFile && existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
const fromFile = (name) => (env.match(new RegExp(`^${name}=(.*)$`, 'm')) || [])[1]?.trim().replace(/^["']|["']$/g, '');
const key = process.env.ELEVENLABS_API_KEY || fromFile('ELEVENLABS_API_KEY');
const defaultVoice = process.env.ELEVENLABS_VOICE_ID || fromFile('ELEVENLABS_VOICE_ID');
if (!key) {
  console.error('Fant ingen ELEVENLABS_API_KEY (sett den i miljøet, eller pek ELEVENLABS_ENV_FILE på en .env-fil)');
  process.exit(1);
}
const BASE = 'https://api.elevenlabs.io';
const headers = { 'xi-api-key': key };

async function getJson(path) {
  const r = await fetch(BASE + path, { headers });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

const [cmd, ...rest] = process.argv.slice(2);

if (cmd === 'info') {
  const sub = await getJson('/v1/user/subscription');
  console.log(`plan: ${sub.tier} | tegn brukt: ${sub.character_count} av ${sub.character_limit} | status: ${sub.status}`);
  const models = await getJson('/v1/models');
  console.log('\nmodeller som kan lage tale:');
  for (const m of models.filter((x) => x.can_do_text_to_speech)) {
    const langs = (m.languages || []).map((l) => l.language_id);
    console.log(`  ${m.model_id.padEnd(28)} norsk: ${langs.includes('no') || langs.includes('nor') || langs.includes('nb') ? 'ja' : 'nei'}  maks tegn: ${m.max_characters_request_free_user ?? '?'} / ${m.max_characters_request_subscribed_user ?? '?'}`);
  }
  const voices = await getJson('/v1/voices');
  console.log(`\nstemmer (${voices.voices.length}), standardstemme i .env: ${defaultVoice ? 'satt' : 'ikke satt'}`);
  for (const v of voices.voices) {
    const l = v.labels || {};
    const mark = v.voice_id === defaultVoice ? '*' : ' ';
    console.log(` ${mark}${v.voice_id}  ${String(v.name).slice(0, 34).padEnd(34)} ${v.category.padEnd(12)} ${[l.gender, l.age, l.accent, l.language, l.descriptive, l.use_case].filter(Boolean).join(', ')}`);
  }
} else if (cmd === 'tts') {
  const [out, voiceId, modelId, lang, stability, speed, style, ...words] = rest;
  const text = words.join(' ');
  const body = {
    text,
    model_id: modelId,
    language_code: lang,
    voice_settings: { stability: Number(stability), similarity_boost: 0.8, style: Number(style), speed: Number(speed), use_speaker_boost: true },
  };
  let r = await fetch(`${BASE}/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok && r.status === 400) {
    // Some models do not take language_code: try once more without it.
    const first = (await r.text()).slice(0, 200);
    delete body.language_code;
    r = await fetch(`${BASE}/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (r.ok) console.log(`(uten language_code; første svar: ${first})`);
  }
  if (!r.ok) throw new Error(`tts: HTTP ${r.status} ${(await r.text()).slice(0, 400)}`);
  writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  console.log(`ok ${out} (${text.length} tegn)`);
} else if (cmd === 'stt') {
  const [file] = rest;
  const form = new FormData();
  form.append('model_id', 'scribe_v1');
  form.append('file', new Blob([readFileSync(file)], { type: 'audio/mpeg' }), 'clip.mp3');
  const r = await fetch(`${BASE}/v1/speech-to-text`, { method: 'POST', headers, body: form });
  if (!r.ok) throw new Error(`stt: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  console.log(`${file}: [${j.language_code}] ${j.text}`);
} else if (cmd === 'sfx') {
  const [out, seconds, ...words] = rest;
  const r = await fetch(`${BASE}/v1/sound-generation?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ text: words.join(' '), duration_seconds: Number(seconds), prompt_influence: 0.5 }),
  });
  if (!r.ok) throw new Error(`sfx: HTTP ${r.status} ${(await r.text()).slice(0, 400)}`);
  writeFileSync(out, Buffer.from(await r.arrayBuffer()));
  console.log(`ok ${out}`);
} else {
  console.error('ukjent kommando');
  process.exit(1);
}
