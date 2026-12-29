'use strict';
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const exec = require('node:util').promisify(require('node:child_process').execFile);
const axios = require('axios');
const { ffmpegPath } = require('./video-frames');

const {getProfile,genderFor,audioFilters}=require('./voice-profiles');
const presets = {
  default:[163,48,54], therapist:[136,51,38], detective:[145,31,34], hacker:[188,49,32],
  gopnik:[190,42,63], toxic:[201,36,73], scientist:[156,50,27], anime:[195,77,80],
  dostoevsky:[131,36,46], lenin:[170,60,74], putin:[141,41,26], nietzsche:[142,34,52],
  sartre:[148,42,35], camus:[151,46,40], trump:[175,53,78], kafka:[140,40,22],
  chekhov:[158,45,46], satan:[133,21,66], god:[128,32,31]
};
let engine, renderer, busy = false;
function diction(text, lang='ru') {
  let clean = text.replace(/https?:\/\/\S+/gi,' ').replace(/[\[\]<>_*#\x00-\x1f]/g,' ')
    .replace(/[^\p{L}\p{N}.,!?:;…'’ —-]/gu,' ').replace(/\s+/g,' ').trim();
  if (lang==='ru') clean=clean
    .replace(/(?<!\p{L})Telegram(?!\p{L})/giu,'Телеграм')
    .replace(/(?<!\p{L})YouTube(?!\p{L})/giu,'Ютуб')
    .replace(/(?<!\p{L})Wi[- ]?Fi(?!\p{L})/giu,'вай фай')
    .replace(/(?<!\p{L})ИИ(?!\p{L})/gu,'искусственный интеллект')
    .replace(/(?<!\p{L})ПК(?!\p{L})/gu,'пэ ка');
  return clean.replace(/([!?.,])\1+/g,'$1').replace(/\s+[—-]\s+/gu,', ').trim();
}
function delivery(key,lang) {
  const [rate,pitch,range]=presets[key] || presets.default;
  return [Math.round((lang==='ru' || lang==='uk' ? 138 : 148)+(rate-163)*0.25),
    Math.round(49+(pitch-48)*0.42), Math.round(45+(range-54)*0.45)];
}
async function speech(text, key, lang='ru', gender) {
  gender=genderFor(key,gender);
  const [rate,pitch,range] = delivery(key,lang);
  const clean = diction(text,lang).slice(0,800);
  if (!clean) throw new Error('Empty voice');
  if (lang === 'en' && process.env.EDGE_TTS_DISABLED !== '1') {
    const audio = await require('./edge').english(clean,rate,gender,getProfile(key).alternate);
    if (audio) return audio;
    throw Object.assign(new Error('English neural voice unavailable'), {
      code:'ENGLISH_UNAVAILABLE',
      userMessage:'Английская озвучка временно недоступна. Текст: '+clean
    });
  }
  if (lang === 'ru') {
    if (process.env.EDGE_TTS_DISABLED !== '1') {
      const edge = await require('./edge').russian(clean,rate,gender,getProfile(key).alternate);
      if (edge) return edge;
    }
    if (gender==='female') throw Object.assign(new Error('Female voice unavailable'), {
      code:'FEMALE_UNAVAILABLE',userMessage:'Женская озвучка временно недоступна. Текст: '+clean
    });
    const pcm = await require('./neural').russian(clean,rate);
    if (pcm) return pcm;
    if (process.env.PIPER_DISABLED !== '1') {
      throw Object.assign(new Error('Russian neural voice unavailable'), {
        code:'PIPER_UNAVAILABLE',
        userMessage:'Русский нейроголос недоступен. Попробуй позже или сократи текст.\nТекст озвучки: '+clean
      });
    }
  }
  engine ||= import('@echogarden/espeak-ng-emscripten').then(async mod => {
    const m = await mod.default();
    return new m.eSpeakNGWorker();
  });
  const speaker = await engine;
  speaker.set_voice(lang === 'en' ? 'en-us' : lang);
  speaker.set_rate(rate);
  speaker.set_pitch(pitch);
  speaker.set_range(range);
  const chunks = [];
  speaker.synthesize(clean, samples => {
    if (samples?.length) chunks.push(Buffer.from(new Uint8Array(samples.buffer,samples.byteOffset,samples.byteLength)));
  });
  if (!chunks.length) throw new Error('No speech');
  return Buffer.concat(chunks);
}
async function job(task) {
  if (busy) throw Object.assign(new Error(),{userMessage:'Обрабатываю другой файл. Попробуй через несколько секунд.'});
  busy = true;
  let dir;
  try {
    dir = await fs.mkdtemp(path.join(os.tmpdir(),'tg-studio-'));
    const write = (name,bytes) => fs.writeFile(path.join(dir,name),bytes,{mode:0o600});
    const render = async (args,out) => {
      await exec(ffmpegPath(),['-nostdin','-hide_banner','-loglevel','error','-threads','1',
        '-filter_threads','1','-protocol_whitelist','file',...args,'-threads','1',out],
        {cwd:dir,timeout:35000,killSignal:'SIGKILL',windowsHide:true,maxBuffer:64000});
      return fs.readFile(path.join(dir,out));
    };
    return await task(write,render);
  } finally {
    try { if(dir) await fs.rm(dir,{recursive:true,force:true,maxRetries:3}); }
    finally { busy = false; }
  }
}
async function download(ctx,file,limit=20*1024*1024) {
  if (file.file_size > limit) throw Object.assign(new Error(),{userMessage:'Файл слишком большой.'});
  const link=await ctx.telegram.getFileLink(file.file_id);
  const response=await axios.get(String(link),{responseType:'arraybuffer',timeout:18000,maxContentLength:limit});
  return Buffer.from(response.data);
}
const pcm=['-f','s16le','-ar','22050','-ac','1','-i','voice.raw'];
function voice(text,key,lang='ru',gender,effects=true) {
  return job(async(write,render)=>{
    await write('voice.raw',await speech(text,key,lang,gender));
    return render([...pcm,'-af',audioFilters(key,effects).join(','),'-c:a','libopus','-b:a','48k','-ar','48000','-application','voip'],'voice.ogg');
  });
}
// Fit natural speech by measuring the actual PCM. Never cut the audio mid-word.
async function narration(text, key, lang, seconds, custom, gender) {
  const maxBytes = Math.floor(seconds * 44100);
  const words = diction(text,lang).split(/\s+/);
  const tooLong = () => Object.assign(new Error('Script too long'), {
    userMessage:'Текст не помещается без ускорения. Сократи его примерно до '+Math.max(1,Math.floor(seconds*1.6))+' слов.'
  });
  if (custom && words.join(' ').length>800) throw tooLong();
  let length = custom ? words.length : Math.min(words.length, Math.max(1,Math.floor(seconds*2.2)));
  while (length>0) {
    const phrase = words.slice(0,length).join(' ').replace(/[,;:—-]+$/,'');
    if (!phrase) throw tooLong();
    const audio = await speech(phrase,key,lang,gender);
    if (audio.length <= maxBytes) return {audio,phrase};
    if (custom) throw tooLong();
    const next = Math.min(length-1,Math.floor(length*maxBytes/audio.length*0.94));
    const sentenceEnd = words.slice(0,next).findLastIndex(w=>/[.!?…]$/u.test(w));
    length = sentenceEnd>=0 ? sentenceEnd+1 : next;
  }
  throw tooLong();
}
// Read presentation timestamps without decoding video or counting the old soundtrack.
async function videoDuration(render) {
  const data = await render(['-f','mov','-i','clip.mp4','-map','0:v:0','-c:v','copy',
    '-f','framecrc','-fs','1048576'],'timing.txt');
  const log = data.toString('ascii');
  const tb = log.match(/^#tb 0:\s*(\d+)\/(\d+)/m);
  let first=Infinity, end=-Infinity;
  for (const line of log.split('\n')) {
    if (!line.startsWith('0,')) continue;
    const [, ,pts,duration]=line.split(',',4).map(Number);
    first=Math.min(first,pts);
    end=Math.max(end,pts+duration);
  }
  const seconds=tb && (end-first)*Number(tb[1])/Number(tb[2]);
  if (!(seconds>0 && seconds<=60.999) || data.length>=1048576)
    throw Object.assign(new Error('Invalid video duration'),{userMessage:'Не удалось определить длину видео. Нужен ролик до 60 секунд.'});
  return seconds;
}

// Spread remaining time over existing pauses when the script is unusually short.
function spaceSpeech(audio, seconds) {
  const target=Math.round(seconds*22050);
  const samples=audio.length/2;
  if (target<=samples) return audio;
  const gaps=[];
  let start=0;
  for (let i=0;i<samples;i++) {
    if (Math.abs(audio.readInt16LE(i*2))<180) continue;
    if (start>0 && i-start>=2205) gaps.push(Math.floor((start+i)/2)*2);
    start=i+1;
  }
  if (!gaps.length) return audio;
  const parts=[];
  let prev=0,added=0;
  for (let i=0;i<gaps.length;i++) {
    const until=Math.round((target-samples)*(i+1)/gaps.length);
    parts.push(audio.subarray(prev,gaps[i]),Buffer.alloc((until-added)*2));
    added=until;
    prev=gaps[i];
  }
  return Buffer.concat([...parts,audio.subarray(prev)]);
}

async function dub(ctx,file,key,script,options={}) {
  const text = await script();
  return job(async(write,render)=>{
    await write('clip.mp4',await download(ctx,file));
    const seconds=await videoDuration(render);
    const lang=options.lang || 'ru';
    const target=Math.max(seconds*0.95,seconds-0.12);
    const make = input=>narration(input,key,lang,target*1.22,options.custom,options.gender);
    let {audio,phrase}=await make(text);
    const duration=audio.length/44100;
    if (!options.custom && options.expand && duration<target*0.72) {
      const count=Math.min(Math.ceil(seconds*3), Math.round(phrase.split(/\s+/).length*target/duration));
      try {
        const expanded=await make(await options.expand(count,seconds));
        if (expanded.audio.length>audio.length) ({audio,phrase}=expanded);
      } catch { /* Keep the complete first take if the rewrite fails. */ }
    }
    const tempo=Math.max(0.82,audio.length/44100/target);
    await write('voice.raw',spaceSpeech(audio,target*tempo));
    const filters=[...audioFilters(key,options.effects,tempo),
      'aresample=44100','apad','atrim=end_sample='+Math.round(seconds*44100),'asetpts=PTS-STARTPTS'];
    const video = await render(['-f','mov','-i','clip.mp4',...pcm,'-map','0:v:0','-map','1:a:0',
      '-af',filters.join(','),'-c:v','copy','-c:a','aac','-ar','44100','-b:a','96k',
      '-movflags','+faststart'],'dub.mp4');
    if (options.onText) options.onText(phrase);
    return video;
  });
}
function sticker(ctx,file,video) {
  return job(async(write,render)=>{
    await write('source',await download(ctx,file,video?20*1024*1024:5*1024*1024));
    const input=video ? ['-ss',String(Math.max(0,((file.duration || 1)-1)/2)),'-f','mov'] : ['-f','image2pipe'];
    return render([...input,'-i','source','-an','-frames:v','1','-vf',
      'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0',
      '-c:v','libwebp','-quality','80'],'sticker.webp');
  });
}
function escapeXml(str) {
  return str.replace(/[\x00-\x1f]/g,' ').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
function wrap(text) {
  const lines=[];
  let line='';
  for (const word of text.split(/\s+/)) {
    if (line && line.length+word.length>27) { lines.push(line); line=''; }
    let rest=word;
    while (rest.length>27) { lines.push(rest.slice(0,27)); rest=rest.slice(27); }
    line=(line+' '+rest).trim();
  }
  if (line) lines.push(line);
  if (lines.length>9) lines[8]=lines[8].slice(0,25)+'…';
  return lines.slice(0,9);
}
async function quote(ctx,msg,name,text) {
  return job(async()=>{
    const api=require('@resvg/resvg-wasm');
    renderer ||= fs.readFile(require.resolve('@resvg/resvg-wasm/index_bg.wasm')).then(b=>api.initWasm(b));
    await renderer;
    const font=await fs.readFile(require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'));
    let avatar='<text x="118" y="128" font-size="40" text-anchor="middle" fill="#122629">'+escapeXml(Array.from(name)[0] || '?')+'</text>';
    if (!msg.sender_chat && msg.from?.id) {
      try {
        const profile=await ctx.telegram.getUserProfilePhotos(msg.from.id,0,1);
        const pic=profile.photos[0]?.[0];
        if (pic) avatar='<image x="72" y="66" width="92" height="92" clip-path="url(#avatar)" xlink:href="data:image/jpeg;base64,'+
          (await download(ctx,pic,512*1024)).toString('base64')+'"/>';
      } catch { /* use initial */ }
    }
    const lines=wrap(text), height=310+lines.length*60;
    const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="'+height+'" font-family="DejaVu Sans" font-weight="700">'+
      '<defs><clipPath id="avatar"><circle cx="118" cy="112" r="46"/></clipPath></defs>'+
      '<rect width="100%" height="100%" fill="#13242b"/><circle cx="118" cy="112" r="46" fill="#8ce5c8"/>'+avatar+
      '<text x="190" y="123" font-size="34" fill="#8ce5c8">'+escapeXml(name.slice(0,24))+'</text>'+
      '<text x="1090" y="164" font-size="140" fill="#8ce5c8" text-anchor="end">“</text>'+
      lines.map((line,i)=>'<text x="74" y="'+(238+i*60)+'" font-size="42" fill="#fffdf3">'+escapeXml(line)+'</text>').join('')+
      '<path stroke="#537078" d="M75 '+(height-87)+'h1050"/><text x="76" y="'+(height-40)+'" font-size="23" fill="#adbec1">ЦИТАТА ДНЯ    /    '+new Date(msg.date*1000).toISOString().slice(0,10)+'</text></svg>';
    const instance=new api.Resvg(svg,{font:{fontBuffers:[font],loadSystemFonts:false,defaultFontFamily:'DejaVu Sans'}});
    const image=instance.render();
    try { return Buffer.from(image.asPng()); }
    finally { image.free?.(); instance.free?.(); }
  });
}
module.exports={voice,quote,dub,sticker,wrap,presets,delivery,diction,narration};
