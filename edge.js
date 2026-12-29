'use strict';
const exec = require('node:util').promisify(require('node:child_process').execFile);
const { ffmpegPath } = require('./video-frames');

async function synthesize(text, voice, rate, locale) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
  const tts = new MsEdgeTTS({connectionTimeoutMs:4000, synthesisTimeoutMs:12000});
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {voiceLocale:locale});
    const delta = Math.round((rate / (locale==='en-US' ? 148 : 138) - 1) * 100);
    const {audioStream} = tts.toStream(text.replace(/[<>&]/g,' '), {rate:(delta>=0?'+':'')+delta+'%'});
    const chunks = [];
    let size = 0;
    for await (const chunk of audioStream) {
      size += chunk.length;
      if (size > 2000000) throw new Error('Oversized Edge audio');
      chunks.push(chunk);
    }
    if (size < 256) throw new Error('Empty Edge audio');
    return Buffer.concat(chunks);
  } finally { tts.close(); }
}

function english(text, rate, gender, alternate=false) {
  const voices = gender==='female'
    ? ['en-US-AvaMultilingualNeural','en-US-EmmaMultilingualNeural']
    : ['en-US-BrianMultilingualNeural','en-US-AndrewMultilingualNeural'];
  if (alternate) voices.reverse();
  return render(text,rate,voices,'en-US');
}

function russian(text, rate, gender, alternate=false) {
  const voices = gender==='female'
    ? ['en-US-AvaMultilingualNeural','en-US-EmmaMultilingualNeural']
    : ['ru-RU-DmitryNeural','en-US-BrianMultilingualNeural'];
  if (alternate) voices.reverse();
  return render(text,rate,voices,'ru-RU');
}

async function render(text, rate, voices, locale) {
  for (const voice of voices) {
    const start = Date.now();
    try {
      const mp3 = await synthesize(text,voice,rate,locale);
      const task = exec(ffmpegPath(),['-hide_banner','-loglevel','error','-threads','1',
        '-filter_threads','1','-protocol_whitelist','pipe','-f','mp3','-i','pipe:0',
        '-ar','22050','-ac','1','-f','s16le','pipe:1'],
        {encoding:'buffer',timeout:8000,maxBuffer:9000000,killSignal:'SIGKILL'});
      task.child.stdin.on('error',()=>{});
      task.child.stdin.end(mp3);
      const {stdout} = await task;
      if (!stdout.length) throw new Error('Empty PCM');
      console.info('Edge TTS',voice,Date.now()-start,'ms');
      return stdout;
    } catch (e) { console.warn('Edge TTS unavailable',voice,e.code || e.name); }
  }
}
module.exports = {russian,english};
