'use strict';

// Presets use stock voices only. Filter strings are constants, never chat input.
function profile(name,style,semitones,filters,female=false,alternate=false) {
  return {name,style,semitones,filters,gender:female?'female':'male',alternate};
}
const profiles={
  default:profile('Жопик Попик','живой, звонкий',0.5,'treble=g=2'),
  therapist:profile('Психотерапевт','мягкий, тёплый',-0.65,'bass=g=2,treble=g=-2',true,true),
  detective:profile('Детектив','низкий, сдержанный',-1.6,'bass=g=3,lowpass=f=5300',false,true),
  hacker:profile('Киберпанк-хакер','электронный, с пульсацией',-0.4,'highpass=f=230,lowpass=f=4700,tremolo=f=42:d=0.32',true),
  gopnik:profile('Гопник','басовитый, напористый',-1.2,'bass=g=4,equalizer=f=1200:t=q:w=1:g=3'),
  toxic:profile('Токсик','резкий, быстрый',1.25,'highpass=f=155,treble=g=4',false,true),
  scientist:profile('Учёный','чёткий, ровный',0.25,'equalizer=f=2600:t=q:w=1:g=3',true,true),
  anime:profile('Аниме','высокий, игривый',2.45,'treble=g=3,vibrato=f=6:d=0.08',true),
  dostoevsky:profile('Достоевский','густой, тёмный',-1.8,'bass=g=3,treble=g=-3'),
  lenin:profile('Ленин','ораторский, эффект рупора',1.05,'highpass=f=320,lowpass=f=3400,equalizer=f=1600:t=q:w=1:g=4'),
  putin:profile('Путин','строгий, студийный',-0.8,'equalizer=f=800:t=q:w=1:g=2,treble=g=-1',false,true),
  nietzsche:profile('Ницше','глубокий, драматичный',-2.1,'bass=g=2,aecho=0.88:0.9:48:0.16',false,true),
  sartre:profile('Сартр','сухой, приглушённый',-0.45,'highpass=f=150,lowpass=f=4900'),
  camus:profile('Камю','спокойный, воздушный',0.65,'treble=g=2,aecho=0.9:0.9:34:0.12',false,true),
  trump:profile('Трамп','энергичный, с акцентом на середине',0.85,'equalizer=f=1050:t=q:w=1:g=4,treble=g=1',false,true),
  kafka:profile('Кафка','тревожный, с лёгким дрожанием',-1.05,'vibrato=f=4:d=0.18,lowpass=f=4400'),
  chekhov:profile('Чехов','камерный, тёплый',-0.25,'bass=g=2,equalizer=f=2800:t=q:w=1:g=1.5',false,true),
  satan:profile('Сатана','очень низкий, с гулким эхом',-3.8,'bass=g=4,tremolo=f=22:d=0.18,aecho=0.8:0.85:65|112:0.29|0.17'),
  god:profile('Бог','торжественный, объёмный',-2.45,'bass=g=2,treble=g=2,aecho=0.85:0.85:85|155:0.24|0.14',false,true)
};
function getProfile(key) {
  return Object.hasOwn(profiles,key) ? profiles[key] : profiles.default;
}
function genderFor(key,mode) {
  return mode==='male' || mode==='female' ? mode : getProfile(key).gender;
}
// The input is mono 22050 Hz. Compensate pitch shift and fit the dub in one tempo pass.
function audioFilters(key,effects=true,tempo=1) {
  const p=getProfile(key);
  const rate=effects ? Math.round(22050*2**(p.semitones/12)) : 22050;
  const filters=['highpass=f=75'];
  if (rate!==22050) filters.push('asetrate='+rate,'aresample=22050');
  const speed=tempo*22050/rate;
  if (Math.abs(speed-1)>0.00001) filters.push('atempo='+speed.toFixed(6));
  if (effects) filters.push(p.filters);
  filters.push('alimiter=limit=0.94');
  return filters;
}
module.exports={profiles,getProfile,genderFor,audioFilters};
