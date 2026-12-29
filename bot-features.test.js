const { test } = require('node:test');
const assert = require('node:assert/strict');
const axios = require('axios');
const { parseFrequency, reservePost, freeModel, readMedia, mediaRef, mediaImages, voicePrompt, voiceAnswer } = require('./bot-features');
const { extractAudio, extractFrames, framePlan, ffmpegPath } = require('./video-frames');
const { execFileSync } = require('node:child_process');

test('only free OpenRouter routes', () => {
  assert.ok(freeModel('google/gemma-4-31b-it:free'));
  assert.ok(freeModel('openrouter/free'));
  for (const id of ['', 'openai/gpt-oss-120b', 'a/b:free:online', 'a/b,c/d:free']) {
    assert.ok(!freeModel(id));
  }
});

test('frequency command limits', () => {
  assert.deepEqual(parseFrequency('30%'), { chance: 30 });
  assert.deepEqual(parseFrequency('chance 0'), { chance: 0 });
  assert.deepEqual(parseFrequency('every 3'), { every: 3 });
  for (const arg of ['101%', '-1%', 'every 0', 'every 1001', 'every 1.5']) {
    assert.equal(parseFrequency(arg), null);
  }
});

test('albums count once, even after restart', () => {
  const state = { autoCommentFrequency: { every: 2 } };
  assert.equal(reservePost(state, 'album:1'), false);
  assert.equal(reservePost(state, 'album:1'), false);
  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(reservePost(restored, 'album:2'), true);
  assert.equal(reservePost(restored, 'album:2'), false);
});

test('percentage cutoff and default', () => {
  const state = { autoCommentFrequency: { chance: 30 } };
  assert.ok(reservePost({}, 'a'));
  assert.ok(reservePost(state, 'a', () => 0.29));
  assert.ok(!reservePost(state, 'b', () => 0.30));
});

const ctx = { telegram: { getFileLink: async () => 'https://example.invalid/private' } };
const video = mediaRef({ video_note: { file_id: 'v', thumbnail: { file_id: 't' } } });
function mockMedia(t) {
  t.mock.method(axios, 'get', async () => ({ data: Buffer.from('dummy') }));
  return {
    sampleVideo: async () => null,
    decodeAudio: async () => Buffer.from('audio'),
    groq: { audio: { transcriptions: { create: async ({ file }) => ({ text: file.name }) } } },
    fetchPreview: async () => 'data:image/jpeg;base64,AAAA'
  };
}
test('voice goes to Whisper without video processing', async t => {
  const result = await readMedia(ctx, mediaRef({voice:{}}), '', mockMedia(t));
  assert.match(result.text, /voice.ogg/);
  assert.equal(result.transcript, result.text);
  assert.ok(!result.image);
});
test('direct speech is plain text and keeps the message being answered', () => {
  assert.equal(voicePrompt('Привет!').text, 'Привет!');
  const prompt = voicePrompt('А где это?', '', 'Видно плитку');
  assert.match(prompt.text, /Видно плитку/);
  assert.ok(prompt.text.endsWith('А где это?'));
});
test('question about a recording is separate from the quoted speech', () => {
  const prompt = voicePrompt('Перезвони завтра', 'Когда звонить?');
  assert.match(prompt.text, /«?Перезвони завтра/);
  assert.ok(prompt.text.endsWith('Вопрос: Когда звонить?'));
});
test('a fictitious voice limitation falls back to actual speech', () => {
  const reply = 'У меня нет ушей — только слуховой модуль. Перепиши текстом.';
  assert.equal(voiceAnswer(reply, 'Ты тут?'), 'Распознал так: «Ты тут?»');
  assert.equal(voiceAnswer('Да, я здесь.', 'Ты тут?'), 'Да, я здесь.');
});
test('empty speech is reported before asking the chat model', async t => {
  const options = mockMedia(t);
  options.groq.audio.transcriptions.create = async () => ({ text: ' ' });
  await assert.rejects(readMedia(ctx, mediaRef({voice:{}}), '', options), { code: 'NO_SPEECH' });
});
test('video fallback uses speech and thumbnail if decoding fails', async t => {
  const result = await readMedia(ctx, video, '', mockMedia(t));
  assert.match(result.text, /speech\.flac/);
  assert.ok(result.image && result.notice);
});
test('frame budgets fit up to three vision images', () => {
  for (const [seconds, count] of [[1,12],[10,12],[11,24],[30,24],[31,36],[60,36],[61,48]]) {
    const plan = framePlan(seconds);
    assert.equal(plan.count, count);
    assert.equal(plan.rows * 4 * plan.sheets, count);
    assert.ok(plan.sheets <= 3);
  }
});
test('circle uses all sheets with speech, without preview notice', async t => {
  const options = mockMedia(t);
  const images = ['first', 'second', 'last'];
  options.sampleVideo = async () => ({ ...framePlan(45), seconds: 45, images });
  const result = await readMedia(ctx, video, '', options);
  assert.deepEqual(mediaImages(result).map(x => x.image_url.url), images);
  assert.match(result.text, /speech\.flac/);
  assert.equal(result.notice, undefined);
  options.groq.audio.transcriptions.create = async () => { throw new Error('No audio'); };
  assert.deepEqual((await readMedia(ctx, video, '', options)).images, images);
});
test('FFmpeg samples beginning, middle and end of real MP4 files', async t => {
  const binary = ffmpegPath();
  const run = (args, input) => execFileSync(binary, ['-loglevel', 'error', ...args],
    { input, windowsHide: true, timeout: 15000 });
  try { run(['-version']); } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EACCES') return t.skip('FFmpeg unavailable');
    throw error;
  }
  for (const seconds of [2, 15, 45, 70]) {
    const bytes = run(['-f', 'lavfi', '-i', 'color=white:s=64x48:r=12:d=' + seconds,
      '-vf', 'fade=in:0:' + seconds * 12, '-c:v', 'mpeg4', '-movflags', 'frag_keyframe+empty_moov',
      '-f', 'mp4', 'pipe:1']);
    if (seconds === 2) assert.equal(await extractAudio(bytes), null);
    const result = await extractFrames(bytes, seconds);
    assert.equal(result.images.length, framePlan(seconds).sheets);
    const values = [];
    for (const url of result.images) {
      const pixels = run(['-i','pipe:0','-vf','scale=4:' + result.rows + ':flags=area',
        '-pix_fmt','gray','-f','rawvideo','pipe:1'], Buffer.from(url.split(',')[1], 'base64'));
      values.push(...pixels);
    }
    assert.equal(values.length, result.count);
    assert.ok(values[0] < 30 && values.at(-1) > 160, values.join(','));
    assert.ok(values.every((x, i) => !i || x >= values[i - 1] - 3), values.join(','));
  }
});
test('Gemini quota triggers fallback even for silent clips', async t => {
  const options = mockMedia(t);
  t.mock.method(axios, 'post', async () => { throw { response: { status: 429 } }; });
  options.groq.audio.transcriptions.create = async () => ({ text: '' });
  const result = await readMedia(ctx, video, '', { ...options, googleKey: 'dummy' });
  assert.ok(result.image);
  assert.match(result.notice, /только превью/);
});
test('Gemini accepts bytes without Telegram URL', async t => {
  const options = mockMedia(t);
  t.mock.method(axios, 'post', async (url, body) => {
    assert.ok(!JSON.stringify(body).includes('example.invalid'));
    return { data: { candidates: [{content:{ parts:[{ text: 'Описание' }] }}] } };
  });
  const result = await readMedia(ctx, video, '', { ...options, googleKey: 'dummy' });
  assert.match(result.text, /Описание/);
  assert.equal(result.speech, 'speech.flac');
  assert.ok(!result.notice);
});
test('oversize file rejected before download', async () => {
  await assert.rejects(readMedia({}, mediaRef({video:{file_size: 22000000}}), '', {}), RangeError);
});

test('silent clip skips Whisper and preserves video', async t => {
  const options = mockMedia(t);
  options.decodeAudio = async () => null;
  let calls = 0;
  options.groq.audio.transcriptions.create = async () => { calls++; };
  const result = await readMedia(ctx, video, '', options);
  assert.equal(calls, 0);
  assert.match(result.text, /нет звуковой дорожки/);
});
test('second Whisper model handles quota or empty speech', async t => {
  const options = mockMedia(t);
  for (const status of [429, 0]) {
    const models = [];
    options.groq.audio.transcriptions.create = async ({ model }) => {
      models.push(model);
      if (models.length === 2) return { text: 'Три яблока' };
      if (status) throw { status };
      return { text: '' };
    };
    const result = await readMedia(ctx, video, '', options);
    assert.deepEqual(models, ['whisper-large-v3-turbo', 'whisper-large-v3']);
    assert.equal(result.speech, 'Три яблока');
    assert.match(result.text, /Три яблока/);
  }
});
test('missing FFmpeg still uses native MP4 transcription', async t => {
  const options = mockMedia(t);
  options.decodeAudio = async () => { throw { code: 'ENOENT' }; };
  assert.equal((await readMedia(ctx, video, '', options)).speech, 'video.mp4');
});
test('real stereo AAC video becomes mono FLAC at 16 kHz', async t => {
  const run = (args, input) => execFileSync(ffmpegPath(), ['-loglevel','error',...args],
    { input, windowsHide: true, timeout: 15000 });
  let bytes;
  try {
    bytes = run(['-f','lavfi','-i','color=s=64x64:d=2','-f','lavfi','-i','sine=frequency=550:duration=2',
      '-ac','2','-c:a','aac','-c:v','mpeg4','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EACCES') return t.skip('FFmpeg unavailable');
    throw error;
  }
  const track = await extractAudio(bytes);
  assert.equal(track.toString('ascii', 0, 4), 'fLaC');
  const pcm = run(['-i','pipe:0','-f','s16le','pipe:1'], track);
  assert.ok(pcm.length >= 63000 && pcm.length < 68000);
  assert.ok(pcm.some(x => x !== 0));
});
