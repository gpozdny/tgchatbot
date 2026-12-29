'use strict';
const fs = require('node:fs/promises');
const {createWriteStream} = require('node:fs');
const {pipeline} = require('node:stream/promises');
const {createHash} = require('node:crypto');
const path = require('node:path');
const exec = require('node:util').promisify(require('node:child_process').execFile);

const model = 'https://huggingface.co/IhorShevchuk/piper1-voices-fp16-quantized/resolve/1455883dac179e571c6508ac288944ef5e6b716d/ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium';
const cache = path.join(__dirname, 'data', 'piper-dmitri-v1');
const binary = path.join(cache, 'piper', 'piper');
let retryAt = 0;

async function download(url, file, hash, limit) {
  const res = await fetch(url, {signal: AbortSignal.timeout(60000)});
  if (!res.ok) throw new Error('HTTP '+res.status);
  const digest = createHash('sha256');
  let size = 0;
  await pipeline(res.body, async function* (stream) {
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > limit) throw new Error('Download too large');
      digest.update(chunk);
      yield chunk;
    }
  }, createWriteStream(file, {flags:'wx', mode:0o600}));
  if (digest.digest('hex') !== hash) throw new Error('Checksum mismatch');
}

// The studio serializes jobs. Publish the entire verified bundle atomically.
async function install() {
  if (await fs.access(binary).then(()=>true,()=>false)) return;
  await fs.mkdir(path.dirname(cache), {recursive:true});
  const dir = await fs.mkdtemp(cache+'-');
  try {
    const archive = path.join(dir,'piper.tgz');
    await download('https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz',
      archive,'a50cb45f355b7af1f6d758c1b360717877ba0a398cc8cbe6d2a7a3a26e225992',40000000);
    await exec('tar',['-xzf',archive],{cwd:dir,timeout:30000});
    await fs.unlink(archive);
    await download(model+'.int8.onnx',path.join(dir,'voice.onnx'),
      'a7781248fb98fbbe304d23ca50aecfabea5b217aea43034216982ac6a9288d1d',19000000);
    await download(model+'.onnx.json',path.join(dir,'voice.onnx.json'),
      '667ef3117bc642c2892dff7690d8bdc8ca4228aeaa783b2dc1416df632855e0d',10000);
    await fs.rename(dir,cache);
  } finally {
    await fs.rm(dir,{recursive:true,force:true});
  }
}

// Use sentence boundaries first. Prefer a comma or a balanced break over
// a dangling preposition or a single trailing word on small hosts.
function phrases(text, max=32) {
  const lines = [];
  for (const sentence of text.trim().split(/(?<=[.!?…])\s+/u)) {
    const words = sentence.split(/\s+/);
    if (words.some(w=>w.length>max || /\d{7}/.test(w))) throw new Error('Long token');
    while (words.join(' ').length > max) {
      let best=1, score=-Infinity;
      for (let i=1;i<words.length;i++) {
        const part=words.slice(0,i).join(' ');
        if (part.length>max) break;
        const rest=words.slice(i).join(' ');
        const rank=part.length + (/[,;:]$/.test(part)?20:0)
          - (/(?:^|\s)(?:и|в|во|к|с|у|за|о|от|по|не|на|для|из|про|а|но|что)$/iu.test(part)?18:0)
          - (rest.length<9?15:0);
        if (rank>score) { best=i; score=rank; }
      }
      lines.push(words.splice(0,best).join(' '));
    }
    lines.push(words.join(' '));
  }
  return lines.join('\n')+'\n';
}

async function russian(text, rate) {
  if (process.platform !== 'linux' || process.arch !== 'x64' ||
      process.env.PIPER_DISABLED === '1' || Date.now() < retryAt) return;
  const limit = process.constrainedMemory?.();
  const free = limit ? limit - process.memoryUsage().rss : Infinity;
  let input;
  try { input = phrases(text,free>=220*1024*1024 ? 54 : free>=160*1024*1024 ? 32 : 23); } catch { return; }
  try {
    await install();
    // Reserve room for the separate process on memory-limited hosts.
    if (limit && limit - process.memoryUsage().rss < 132 * 1024 * 1024) {
      throw new Error('Insufficient memory for Piper');
    }
    const task = exec(binary, ['-m','voice.onnx','--output_raw','--length_scale',String(1.05 * 138/rate),
      '--sentence_silence','0.06'], {
      cwd:cache, encoding:'buffer', timeout:90000, maxBuffer:6000000, killSignal:'SIGKILL',
      env:{MALLOC_ARENA_MAX:'2', OMP_NUM_THREADS:'1', LANG:'C.UTF-8'}
    });
    task.child.stdin.on('error',()=>{});
    task.child.stdin.end(input);
    const {stdout} = await task;
    if (stdout.length < 1000 || stdout.length%2) throw new Error('Empty Piper output');
    return stdout;
  } catch (error) {
    if (process.env.PIPER_TEST === '1') throw error;
    retryAt = Date.now()+300000;
    console.warn('Russian voice unavailable:', error.code || error.name);
  }
}
module.exports = {russian, phrases};
