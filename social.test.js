process.env.EDGE_TTS_DISABLED='1';
const test=require('node:test');
const assert=require('node:assert/strict');
const {observe,installSocial,mood,voiceChance,claim}=require('./social');
if (process.env.PIPER_TEST !== '1') process.env.PIPER_DISABLED='1';
const studio=require('./studio');
test('Piper keeps words intact and bounds the size of speech segments',()=>{
  const {phrases}=require('./neural');
  const text='Сегодня мы проверяем звук и слушаем короткую историю про весёлого кота.';
  const lines=phrases(text).trim().split('\n');
  assert.equal(lines.join(' '),text);
  assert.ok(lines.every(line=>line.length<=32));
  assert.equal(phrases('Сегодня прекрасная погода! Привет.'),'Сегодня прекрасная погода!\nПривет.\n');
  assert.equal(phrases('Я давно хотел спросить, как твои дела?'),'Я давно хотел спросить,\nкак твои дела?\n');
  assert.throws(()=>phrases('1'.repeat(100)),/Long token/);
});
test('Russian speech never silently switches to the robotic voice',async t=>{
  const saved=process.env.PIPER_DISABLED;
  delete process.env.PIPER_DISABLED;
  t.mock.method(require('./neural'),'russian',async()=>undefined);
  try {
    await assert.rejects(studio.narration('Привет','default','ru',10,true),{code:'PIPER_UNAVAILABLE'});
  } finally {
    if (saved!==undefined) process.env.PIPER_DISABLED=saved;
  }
});
const {execFileSync}=require('node:child_process');
const {ffmpegPath}=require('./video-frames');
test('preferences, consent, mood decay, contradiction and chat privacy',()=>{
  const r={}, p={};
  observe(r,p,'Я люблю кофе',1,100000);
  assert.equal(p.facts,undefined);
  Object.assign(p,{memory:true,detect:true,roast:true});
  observe(r,p,'Я люблю кофе',2,100001);
  assert.equal(observe(r,p,'Я не люблю кофе',3,100002).id,2);
  assert.equal(claim('Я люблю кофе?'),undefined);
  assert.equal(p.samples.length,2);
  assert.equal(p.facts.length,2);
  for(let i=0;i<12;i++)observe(r,p,'Спасибо!',4+i,100004+i);
  assert.equal(mood(r,100020).name,'радостное');
  assert.equal(mood(r,100020+86400000).name,'спокойное');
  assert.equal(voiceChance('always'),100);
  assert.equal(voiceChance('101'),null);
});
test('settings, opt-out, scheduled news and per-chat voice policy',async()=>{
  const commands={}, state={}, sent=[];
  const bot={command:(k,f)=>commands[k]=f,telegram:{sendMessage:async(...a)=>sent.push(a)}};
  let admin=false;
  const now=Date.parse('2026-01-03T18:00:00Z');
  const app=installSocial({bot,state,dirty(){},flush(){},args:ctx=>ctx.arg,isAdmin:async()=>admin,
    feed:new Map([[-10,['a','b','c'].map(text=>({text,at:now,name:'n'}))]]),
    cooldown:()=>0,persona:()=> 'default',ask:async()=> 'daily',studio:{voice:async()=>Buffer.from('voice')}});
  const ctx={chat:{type:'supergroup',id:-10},message:{message_id:7,text:'Я люблю кофе'},from:{id:5,username:'abc'},
    reply:async t=>t,replyWithVoice:async()=> 'audio'};
  const run=(cmd,arg='')=>commands[cmd]({...ctx,arg});
  await run('memory','on');await run('detect','on');await run('roast','on');
  app.track(ctx);
  assert.match(app.context(ctx),/кофе/);
  assert.doesNotMatch(app.context({...ctx,chat:{id:-11}}),/кофе/);
  assert.doesNotMatch(app.context({...ctx,from:{id:6}}),/кофе/);
  await run('memory','off');await run('detect','off');await run('roast','off');
  assert.doesNotMatch(app.context(ctx),/кофе/);
  assert.match(await run('roast'),/согласие/);
  await run('voice','always');
  assert.equal(await app.reply(ctx,'text'),'text');
  admin=true;
  await run('voice','always');
  assert.equal(await app.reply(ctx,'text'),'audio');
  await run('news','on');await app.publish(now);await app.publish(now+60000);
  assert.equal(sent.length,1);
});
test('actual Russian voice, quote PNG, WebP and dubbed MP4',async t=>{
  const axios=require('axios');
  const run=(args,input)=>execFileSync(ffmpegPath(),['-loglevel','error',...args],{input,timeout:15000});
  const clip=run(['-f','lavfi','-i','color=blue:s=180x180:r=10:d=3','-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  const ctx={telegram:{getFileLink:async()=>'https://telegram.invalid/media'}};
  t.mock.method(axios,'get',async()=>({data:clip}));
  const voice=await studio.voice('Привет, как твои дела?','detective');
  assert.equal(voice.toString('ascii',0,4),'OggS');
  assert.ok(voice.length>1000);
  const png=await studio.quote(ctx,{date:1700000000},'Антон','Однажды в чате <тест> & друзья');
  assert.equal(png.toString('ascii',1,4),'PNG');
  axios.get.mock.mockImplementation(async()=>({data:png}));
  const photo=await studio.sticker(ctx,{},false);
  assert.equal(photo.toString('ascii',8,12),'WEBP');
  axios.get.mock.mockImplementation(async()=>({data:clip}));
  const sticker=await studio.sticker(ctx,{duration:3},true);
  assert.equal(sticker.toString('ascii',8,12),'WEBP');
  const dubbed=await studio.dub(ctx,{duration:3},'anime',async()=> 'Всем привет!',{gender:'male'});
  const audio=run(['-i','pipe:0','-map','0:a:0','-f','s16le','pipe:1'],dubbed);
  assert.ok(audio.some(x=>x!==0));
});

test('bot middleware dispatches the new commands and restores settings', async()=>{
  const vm=require('node:vm');
  const fs=require('node:fs');
  const path=require('node:path');
  const os=require('node:os');
  const {Context}=require('telegraf');
  const source=fs.readFileSync(path.join(__dirname,'index.js'),'utf8').split('main().catch')[0];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tg-test-'));
  function boot(){
    const sandbox={require:id=>id==='dotenv'?{config(){}}:require(id),
      process:{env:{BOT_TOKEN:'fake',GROQ_API_KEY:'fake',OPENROUTER_API_KEY:'fake'}},
      __dirname:dir,console,setInterval:()=>({unref(){}}),setTimeout:()=>({unref(){}}),clearTimeout,Buffer,URL};
    vm.runInNewContext(source+
      '\nbot.botInfo={id:99,username:"testbot",is_bot:true};bot.telegram.getChatAdministrators=async()=>[];aiCompletion=async()=>({choices:[{message:{content:"Тестовая шутка"}}]});globalThis.dispatch=bot.middleware();globalThis.requests=resetRequests;globalThis.commands=Array.from(commandHandlers.keys());',
      sandbox);
    return sandbox;
  }
  try{
    let app=boot();
    const actions=[];
    async function run(text,chat=123,user=15,status='administrator'){
      const replies=[];
      const message={text,entities:text.startsWith('/') ? [{type:'bot_command',offset:0,length:text.split(' ')[0].length}] : [],
        message_id:1,chat:{id:chat,type:chat<0?'supergroup':'private'},from:{id:user,first_name:'user'}};
      const ctx=new Context({message},{getChatMember:async()=>({status})},{id:99,username:'testbot'});
      ctx.sendChatAction=async action=>actions.push(action);
      ctx.reply=async t=>replies.push(t);
      await app.dispatch(ctx,async()=>{});
      assert.ok(replies.every(x=>x.length<=4096));
      return replies.join('\n');
    }
    assert.equal(await run('Жопик Попик расскажи шутку',-555),'Тестовая шутка');
    assert.ok(actions.includes('typing'));
    const help=await run('/help');
    for(const cmd of app.commands) assert.ok(help.includes('/'+cmd),cmd);
    for(const cmd of ['memory','mood','relationship','detect','roast','news','quote','sticker','dub','voice']){
      assert.ok(app.commands.includes(cmd));
      assert.ok((await run('/'+cmd)).length>0);
    }
    assert.match(await run('/pack create Тестовый набор'),/первый стикер/);
    await run('/pack auto on');
    await run('/memory on');
    await run('/memory add Люблю осень');
    await run('/voice 37');
    app=boot();
    assert.match(await run('/pack'),/Тестовый набор/);
    assert.match(await run('/pack'),/Автодобавление в этом чате включено/);
    assert.match(await run('/memory'),/Люблю осень/);
    assert.match(await run('/voice'),/37%/);
    const start = async chat => (await run('/hardreset',chat)).match(/\/hardreset \d{6}/)[0];
    const expired = await start();
    app.requests.get('123/15').until=0;
    assert.match(await run(expired),/устарел/);
    const canceled = await start();
    await run('/hardreset cancel');
    assert.match(await run(canceled),/устарел/);
    assert.match(await run('/hardreset',-1,15,'member'),/администратор/);
    await run('/voice 52',-1);
    const group = await start(-1);
    assert.match(await run(group,-1,16),/устарел/);
    assert.match(await run(group,-2),/устарел/);
    assert.match(await run(group,-1,15,'member'),/администратор/);
    assert.match(await run('/voice',-1),/52%/);
    assert.match(await run(group,-1),/сброшены/);
    assert.match(await run(group,-1),/устарел/);
    app=boot();
    assert.match(await run('/voice',-1),/ 0%/);
    assert.match(await run('/voice'),/37%/);
    await run(await start());
    app=boot();
    assert.match(await run('/voice'),/ 0%/);
    assert.match(await run('/memory'),/Люблю осень/);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('three direct insults, an apology, neutral contexts and decay',()=>{
  const r={},p={};
  const names=['задетое','раздражённое','злое'];
  ['лох','жопа','чушпан'].forEach((word,i)=>{
    const at=200000+i*30000;
    observe(r,p,'Жопик Попик ты '+word,i,at,true);
    assert.equal(mood(r,at).name,names[i]);
  });
  assert.equal(r.mood.irritation,80);
  assert.equal(p.affinity,29);
  observe(r,p,'Прости!',5,270000,true);
  assert.equal(mood(r,270000).irritation,71);
  assert.equal(mood(r,270000+86400000).name,'спокойное');
  for(const [text,direct] of [['ты не лох',true],['ты лох',false],['что означает «ты лох»?',true],
    ['ты застраховал автомобиль?',true],['Жопик Попик, привет',true],['у меня плохо работает сеть',true]]) {
    const room={}; observe(room,{},text,1,100000,direct);
    assert.equal(room.mood.irritation,12,text);
  }
});
test('dub language is per member, overrides are temporary, group voice is admin-only',async()=>{
  const commands={},state={},seen=[],actions=[];
  const app=installSocial({bot:{command:(k,f)=>commands[k]=f},state,dirty(){},flush(){},
    args:ctx=>ctx.arg,isAdmin:async ctx=>ctx.from.id===1,cooldown:()=>0,persona:()=> 'anime',
    ask:async(id,task,text)=>{seen.push(task);return 'Hallo';},
    studio:{dub:async(ctx,file,key,script,opt)=>{seen.push(opt.lang);opt.onText(await script());return Buffer.from('fake');},
      voice:async(text,key,lang)=>{seen.push(lang);return Buffer.from('fake');}}});
  const ctx={chat:{id:-2,type:'supergroup'},from:{id:1},message:{reply_to_message:{message_id:4,video_note:{duration:6}}},
    reply:async t=>t,replyWithVideo:async (v,e)=>e.caption,replyWithVoice:async()=> 'audio'};
  const run=(cmd,arg,id=1)=>commands[cmd]({...ctx,arg,from:{id}});
  ctx.sendChatAction=async a=>actions.push(a);
  await run('voice','female',2);
  assert.equal(state[-2].voiceGender,undefined);
  await run('voice','женский');
  assert.equal(state[-2].voiceGender,'female');
  await run('dub','female',2);
  assert.equal(state[-2].people[2].dubGender,'female');
  assert.equal(state[-2].people[1].dubGender,undefined);
  await run('voice','male');
  assert.equal(state[-2].voiceGender,'male');
  assert.equal(state[-2].people[2].dubGender,'female');
  await run('dub','lang en');
  assert.match(await run('dub','lang',2),/озвучки: русский/);
  assert.equal(await run('dub','de привет'),'Hallo');
  assert.equal(seen[0],'de');
  assert.match(seen[1],/немецкий/);
  assert.match(await run('dub','lang'),/озвучки: английский/);
  await run('voice','lang pl',2);
  assert.equal(state[-2].voiceLang,undefined);
  await run('voice','lang pl');
  await run('voice','always');
  assert.equal(await app.reply(ctx,'привет'),'audio');
  assert.equal(seen.at(-1),'pl');
  assert.deepEqual(actions,['record_voice','record_voice']);
  await run('voice','effects off',2);
  assert.equal(state[-2].voiceEffects,undefined);
  await run('voice','effects off');
  await run('voice','auto');
  assert.equal(state[-2].voiceEffects,false);
  assert.equal(state[-2].voiceGender,'auto');
  assert.equal(state[-2].voice,100);
  await run('dub','effects off',2);
  await run('dub','auto',2);
  assert.equal(state[-2].people[2].dubEffects,false);
  assert.equal(state[-2].people[2].dubGender,'auto');
  assert.equal(state[-2].people[1].dubEffects,undefined);
  assert.match(await run('voice','list'),/Сатана/);
  assert.equal(await run('voice','test'),'audio');
  assert.equal(await run('dub','test',2),'audio');
});
test('speech is paced without speedup or splitting words',async()=>{
  assert.equal(studio.diction('Видео в Telegram!!!'),'Видео в Телеграм!');
  for(const key of Object.keys(studio.presets)) assert.ok(studio.delivery(key,'ru')[0]<=150);
  const text='Сегодня мы проверяем звук и слушаем короткую историю про весёлого кота.';
  await assert.rejects(studio.narration(text,'anime','ru',1,true,'male'),/too long/);
  const result=await studio.narration(text,'anime','ru',3,false,'male');
  assert.ok(result.audio.length<=3*44100);
  assert.ok(text.startsWith(result.phrase+' '));
  for (const [code,sample] of Object.entries({ru:'Добрый день',uk:'Добрий день',en:'Good morning',de:'Guten Tag',es:'Buenos días',fr:'Bonjour',pl:'Dzień dobry'})) {
    const v=await studio.voice(sample,'default',code);
    assert.ok(v.length>1000,code);
  }
});

test('female speech uses Edge and never swaps to male on failure',async t=>{
  const edge=require('./edge');
  const disabled=process.env.EDGE_TTS_DISABLED;
  delete process.env.EDGE_TTS_DISABLED;
  try {
    t.mock.method(edge,'russian',async(text,rate,gender)=>{
      assert.equal(gender,'female');
      return text==='Привет' ? Buffer.alloc(44100) : undefined;
    });
    const output=await studio.narration('Привет','default','ru',3,true,'female');
    assert.equal(output.audio.length,44100);
    await assert.rejects(studio.narration('Проверка','default','ru',3,true,'female'),{code:'FEMALE_UNAVAILABLE'});
  } finally { process.env.EDGE_TTS_DISABLED=disabled; }
});

test('chat actions refresh only while working and tolerate Telegram failures',async t=>{
  const {withAction}=require('./chat-action');
  const sent=[];
  const ctx={chat:{id:-42},message:{is_topic_message:true,message_thread_id:7},
    sendChatAction:async(a,opts)=>sent.push([a,opts.message_thread_id])};
  t.mock.timers.enable({apis:['setInterval']});
  await assert.rejects(withAction(ctx,'typing',async()=>{
    await Promise.resolve();
    t.mock.timers.tick(4000);
    await Promise.resolve();
    await withAction(ctx,'record_voice',async()=>42);
    throw new Error('test failure');
  }),/test failure/);
  assert.deepEqual(sent,[['typing',7],['typing',7],['record_voice',7],['typing',7]]);
  t.mock.timers.tick(8000);
  assert.equal(sent.length,4);
  ctx.sendChatAction=async()=>{throw new Error('unavailable')};
  assert.equal(await withAction(ctx,'typing',async()=>42),42);
});

test('English voice and dub use Edge with the selected gender and reject robotic fallback',async t=>{
  const edge=require('./edge');
  const disabled=process.env.EDGE_TTS_DISABLED;
  delete process.env.EDGE_TTS_DISABLED;
  const seen=[];
  try {
    t.mock.method(edge,'english',async(text,rate,gender)=>{
      seen.push([text,gender]);
      return text==='Unavailable' ? undefined : Buffer.alloc(44100);
    });
    const file=await studio.voice('Good morning','default','en','female');
    assert.equal(file.toString('ascii',0,4),'OggS');
    const dub=await studio.narration('Hello','default','en',4,true);
    assert.equal(dub.audio.length,44100);
    assert.deepEqual(seen,[['Good morning','female'],['Hello','male']]);
    await assert.rejects(studio.narration('Unavailable','default','en',4,true,'female'),{code:'ENGLISH_UNAVAILABLE'});
  } finally { process.env.EDGE_TTS_DISABLED=disabled; }
});

test('dub matches actual fractional video duration despite rounded Telegram metadata',async t=>{
  const axios=require('axios');
  const clip=execFileSync(ffmpegPath(),['-loglevel','error','-f','lavfi','-i','color=blue:s=96x96:r=25:d=4.36',
    '-c:v','libx264','-bf','0','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  t.mock.method(axios,'get',async()=>({data:clip}));
  const ctx={telegram:{getFileLink:async()=>'https://telegram.invalid/media'}};
  const prior=process.env.EDGE_TTS_DISABLED;
  delete process.env.EDGE_TTS_DISABLED;
  let rewrites=0;
  try {
    t.mock.method(require('./edge'),'english',async text=>{
      const pcm=Buffer.alloc(text==='Hi' ? 44100 : 44100*5);
      for(let i=0;i<pcm.length/2;i++) pcm.writeInt16LE(Math.round(1800*Math.sin(i/15)),i*2);
      return pcm;
    });
    for(const custom of [true,false]){
      const result=await studio.dub(ctx,{duration:4},custom?'satan':'anime',async()=>'Hi',
        {lang:'en',custom,expand:async()=>{rewrites++;return 'Longer script';}});
      // FFmpeg writes version-zero track headers in movie time units.
      const scale=result.readUInt32BE(result.indexOf('mvhd')+16);
      const video=result.indexOf('tkhd'),sound=result.indexOf('tkhd',video+4);
      assert.ok(video>0 && sound>video);
      const lengths=[video,sound].map(offset=>result.readUInt32BE(offset+24)/scale);
      console.log('Dub seconds (video, audio)',lengths);
      for (const length of lengths) assert.ok(Math.abs(length-4.36)<0.025);
    }
    assert.equal(rewrites,1);
  } finally {process.env.EDGE_TTS_DISABLED=prior;}
});

test('all persona filters produce distinct OGG voice messages with automatic and manual selection',async t=>{
  const {profiles,genderFor,audioFilters}=require('./voice-profiles');
  assert.deepEqual(Object.keys(profiles).sort(),Object.keys(studio.presets).sort());
  assert.equal(genderFor('anime','male'),'male');
  assert.equal(genderFor('god','female'),'female');
  assert.deepEqual(audioFilters('satan',false),audioFilters('anime',false));
  const pcm=Buffer.alloc(44100);
  for(let i=0;i<22050;i++) pcm.writeInt16LE(Math.round(6000*Math.sin(i/16)+900*Math.sin(i/2)),2*i);
  const old=process.env.EDGE_TTS_DISABLED;
  delete process.env.EDGE_TTS_DISABLED;
  const inputs=[],outputs=new Set();
  t.mock.method(require('./edge'),'english',async(text,rate,gender)=>{inputs.push(gender);return pcm;});
  try {
    for(const [key,p] of Object.entries(profiles)){
      const ogg=await studio.voice('Example',key,'en','auto');
      assert.equal(inputs.at(-1),p.gender,key);
      assert.equal(ogg.toString('ascii',0,4),'OggS',key);
      assert.ok(ogg.length>1000,key);
      outputs.add(audioFilters(key).join(','));
    }
    assert.equal(outputs.size,Object.keys(profiles).length);
  } finally {process.env.EDGE_TTS_DISABLED=old;}
});

function packHarness() {
  const commands={},db={},sets=new Map(),calls=[];
  let next=0;
  const sticker=id=>({file_id:'file'+id,file_unique_id:'unique'+id,type:'regular'});
  const telegram={async callApi(method,p){
    calls.push({method,p});
    if (method==='getStickerSet') return sets.get(p.name);
    if (method==='deleteStickerFromSet') {
      for(const set of sets.values()) set.stickers=set.stickers.filter(x=>x.file_id!==p.sticker);
      return true;
    }
    const adding=method==='addStickerToSet';
    if (!adding && method!=='createNewStickerSet') throw Error('unexpected API call');
    if (!adding) sets.set(p.name,{owner:p.user_id,stickers:[]});
    const set=sets.get(p.name);
    if (set.owner!==p.user_id) throw Error('wrong owner');
    const item=adding?p.sticker:p.stickers[0];
    set.stickers.push({...sticker(item.sticker.slice(4)),file_id:'set-'+item.sticker});
    return true;
  }};
  installSocial({bot:{command:(k,f)=>commands[k]=f},state:{},packState:db,dirty(){},flush(){},
    args:ctx=>ctx.arg,isAdmin:async ctx=>ctx.from.id===1,cooldown:()=>0,
    imageRef:()=>({fileId:'fake'}),studio:{sticker:async()=>Buffer.from('fake')}});
  const run=async(id,chat,arg,reply,action='pack')=>{
    const messages=[];
    const ctx={chat:{id:chat,type:chat<0?'supergroup':'private'},from:{id},arg,telegram,
      botInfo:{username:'Example_bot'},message:{reply_to_message:reply},
      reply:async text=>messages.push(text),replyWithSticker:async()=>({message_id:7,sticker:sticker(++next)})};
    await commands[action](ctx);
    return messages.join(' ');
  };
  return {run,calls,sets,db,sticker,telegram};
}

test('personal packs wait for first sticker, use Telegram identifiers and delete only a verified member',async()=>{
  const {run,calls,db,sticker,sets}=packHarness();
  const reply={sticker:sticker(1)};
  await run(9,9,'create Мемы');
  assert.equal(calls.length,0);
  await run(9,9,'add',{...reply,has_protected_content:true});
  await run(9,9,'add text',reply);
  assert.equal(calls.length,0);
  assert.match(await run(9,9,'add 🔥',reply),/t.me\/addstickers/);
  const name=db.u9.packs[0].name;
  assert.match(name,/^jp[a-f0-9]+_by_Example_bot$/);
  assert.deepEqual(calls[0].p.stickers,[{sticker:'file1',format:'static',emoji_list:['🔥']}]);
  assert.match(await run(9,9,'add',reply),/уже есть/);
  await run(9,9,'remove',reply);
  assert.equal(sets.get(name).stickers.length,1);
  await run(9,9,'add',{sticker:{...sticker(2),is_video:true}});
  assert.equal(calls.at(-1).p.sticker.format,'video');
  await run(9,9,'remove',{sticker:sticker(3)});
  assert.equal(sets.get(name).stickers.length,2);
  await run(9,9,'remove',reply);
  assert.equal(calls.at(-1).p.sticker,'set-file1');
  assert.equal(sets.get(name).stickers.length,1);
  await run(9,9,'create Второй');
  await run(9,9,'select 1');
  assert.match(await run(9,9,'list'),/✅ 1. Мемы/);
  assert.doesNotMatch(await run(8,8,'list'),/Мемы/);
});

test('group admin controls, member additions and simultaneous creation retain the owner',async()=>{
  const {run,calls,db,sticker}=packHarness();
  for(const cmd of ['create Нет','auto on','select 1','remove'])
    assert.match(await run(2,-10,cmd),/администраторы/);
  await run(1,-10,'group create Общий');
  await Promise.all([2,3].map(id=>run(id,-10,'add',{sticker:sticker(id)})));
  assert.equal(calls.filter(c=>c.method==='createNewStickerSet').length,1);
  assert.equal(calls.at(-1).p.user_id,1);
  assert.equal(db['g-10'].packs[0].ready,true);
  assert.doesNotMatch(await run(1,-11,'list'),/Общий/);
});

test('auto adds only requested sticker outputs, scoped by user and chat, and isolates Telegram errors',async()=>{
  const {run,calls,db,telegram,sets}=packHarness();
  const make=(user,chat)=>run(user,chat,'',{photo:[{}]},'sticker');
  await run(2,2,'create Личный');
  await run(2,2,'auto on');
  await run(1,-10,'create Общий');
  await make(2,-10);
  assert.equal(calls.length,0);
  await run(2,-10,'personal auto on');
  await run(1,-10,'auto on');
  const notice=await make(2,-10);
  const personal=db.u2.packs[0].name,group=db['g-10'].packs[0].name;
  assert.ok(notice.includes(group) && !notice.includes(personal));
  await make(3,-10);
  await make(2,-11);
  assert.equal(sets.get(personal).stickers.length,1);
  assert.equal(sets.get(group).stickers.length,2);
  await run(1,-10,'auto off');
  await make(2,-10);
  assert.equal(sets.get(personal).stickers.length,2);
  assert.equal(sets.get(group).stickers.length,2);
  await run(1,-10,'auto on');
  const api=telegram.callApi;
  telegram.callApi=(m,p)=>{if(p.name===personal) throw Error('network');return api(m,p);};
  assert.match(await make(2,-10),/Личный набор/);
  assert.equal(sets.get(group).stickers.length,3);
});
