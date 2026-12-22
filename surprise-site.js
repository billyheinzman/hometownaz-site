{
const $=s=>document.querySelector(s), fmt=n=>Math.round(n).toLocaleString('en-US');
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const wipe=$('.wipe');
if(wipe){
  const r=wipe.querySelector('input'), set=v=>wipe.style.setProperty('--x',v+'%');
  let auto=!calm; const stop=()=>{auto=false};
  r.addEventListener('input',()=>{stop();set(r.value)}); r.addEventListener('pointerdown',stop);
  if(auto){const t0=performance.now();const go=t=>{if(!auto)return;const k=Math.min(1,(t-t0)/3200);const v=88-38*(1-Math.pow(1-k,3));set(v);r.value=v;if(k<1)requestAnimationFrame(go)};requestAnimationFrame(go)}
}
const yr=$('#yr');
if(yr){
  const pop=[[1960,500],[1970,2427],[1980,3723],[1990,7122],[2000,30848],[2010,117517],[2020,143148],[2025,175304]];
  const land=[[1960,1],[1980,2],[1990,63],[2000,72],[2010,106],[2020,110]];
  const grid=$('.miles'); grid.innerHTML=Array.from({length:110},(_,i)=>`<b${i===60?' class="first"':''}></b>`).join('');
  // squares light up outward from the original square mile
  const cells=[...grid.children].map((e,i)=>({e,d:Math.hypot(i%11-5,(i/11|0)-5)})).sort((a,b)=>a.d-b.d);
  const draw=()=>{
    const y=+yr.value; let p=0,exact=false;
    pop.forEach((a,i)=>{const b=pop[i+1]; if(a[0]===y){p=a[1];exact=true} else if(b&&y>a[0]&&y<b[0]) p=a[1]*Math.pow(b[1]/a[1],(y-a[0])/(b[0]-a[0]))});
    if(!exact) p=Math.round(p/100)*100;
    const l=land.filter(a=>a[0]<=y).pop();
    $('#oy').textContent=y; $('#op').textContent=(exact&&y!==1960?'':'about ')+fmt(p);
    $('#on').textContent=y===2025?'That is the latest Census Bureau estimate.':`Since then, Surprise has added about ${fmt(Math.round((175304-p)/100)*100)} people.`;
    $('#ok').textContent=exact?(y===1960?'Approximate population at incorporation.':y===2025?'Census Bureau estimate, July 1, 2025.':'Decennial census count.'):'Our estimate, drawn between the two nearest counts.';
    $('#ol').textContent=`${l[1]} square mile${l[1]>1?'s':''} (${l[0]} figure)`;
    cells.forEach((c,i)=>c.e.classList.toggle('on',i<l[1]));
    yr.setAttribute('aria-valuetext',`${y}, about ${fmt(p)} people`);
  };
  yr.addEventListener('input',draw); draw();
}
const f=$('#find');
if(f){const cards=[...document.querySelectorAll('.signs article')];f.addEventListener('input',()=>{const q=f.value.trim().toLowerCase();let n=0;cards.forEach(c=>{const m=c.textContent.toLowerCase().includes(q);c.hidden=!m;n+=m});$('#none').hidden=n>0})}
const qz=$('#quiz');
if(qz){
  const Q=[
   ['What was the 1965 to 1973 Town Hall before it was a town hall?',['A root beer stand','A cotton gin','A railroad depot'],0,"It was Saylors' Root Beer Stand on Grand Avenue."],
   ['About how many people lived in Surprise when it incorporated in 1960?',['500','5,000','15,000'],0,'About 500 people on one square mile.'],
   ['Which road is named for two sisters?',['Jomax Road','Bell Road','Greenway Road'],0,'Josephine and Maxine Durham. Jo plus Max.'],
   ['What does Sarival stand for?',['Salt River Valley','Santa Rita Village','A cotton variety'],0,'SAlt RIver VALley, a Goodyear farm name.'],
   ['Surprise grew fastest in which decade?',['2000 to 2010','1980 to 1990','2010 to 2020'],0,'It added 86,669 people in ten years.'],
   ['How many square miles did the city cover in 1980?',['About 2','About 30','About 63'],0,'It reached about 63 by 1990.']];
  let i=0,s=0;
  const show=()=>{
    if(i>=Q.length){qz.innerHTML=`<h3>You got ${s} of ${Q.length}</h3><p>${s===6?'You could lead the tour.':s>3?'You know your town.':'Scroll back up. The answers are all on this site.'}</p><button class="btn" type="button">Play again</button>`;qz.querySelector('button').onclick=()=>{i=s=0;show()};return}
    const [q,o,,why]=Q[i], order=o.map((t,k)=>({t,k})).sort((a,b)=>((a.k*7+i*5+3)%11)-((b.k*7+i*5+3)%11));
    qz.innerHTML=`<fieldset><legend>${q}</legend>${order.map(x=>`<button class="o" type="button" data-k="${x.k}">${x.t}</button>`).join('')}</fieldset><div aria-live="polite"></div><p class="note" style="color:inherit">Question ${i+1} of ${Q.length}</p>`;
    qz.querySelectorAll('.o').forEach(b=>b.onclick=()=>{const good=b.dataset.k==='0';if(good)s++;qz.querySelectorAll('.o').forEach(e=>{e.disabled=true;if(e.dataset.k==='0')e.classList.add('ok')});if(!good)b.classList.add('no');
      qz.querySelector('[aria-live]').innerHTML=`<p><b>${good?'Right.':'Not quite.'}</b> ${why}</p><button class="btn" type="button">${i<Q.length-1?'Next question':'See my score'}</button>`;qz.querySelector('.btn').onclick=()=>{i++;show()}});
  }; show();
}

const me=$('#me');
if(me){
  const F=[['Town Hall was a root beer stand from 1965 to 1973.','surprise-first-businesses.html','See the stand'],
  ['The first town budget was $30,000. That was for everything.','surprise-timeline.html','See the timeline'],
  ['Jomax Road is named for two sisters, Josephine and Maxine.','surprise-street-names.html','More street names'],
  ['In 1978, Surprise surrounded 21 square miles with a strip of land ten feet wide.','surprise-timeline.html','See the timeline'],
  ['Dysart desegregated its school a year before the Supreme Court ruling.','surprise-timeline.html','See the timeline'],
  ['Railroad land here once sold for $2.50 an acre. In 2022, land at Asante went for $133,612.','surprise-follow-the-money.html','Follow the money'],
  ['One mayor used to haul his water from a farm well. He served eight terms.','surprise-answers.html','More answers'],
  ['People were living in the White Tanks more than a thousand years ago.','surprise-map.html','See it on the map'],
  ['Drag racers once ran on an old airfield in what is now north Surprise.','surprise-timeline.html','See the timeline'],
  ['One couple raised twelve children while working the fields. She also sewed the parade costumes.','surprise-people.html','Meet the people'],
  ['For decades, the wrong person got credit for founding Surprise.','surprise-answers.html','Who really did it'],
  ['When it was finished in 1927, the dam at Lake Pleasant was the largest of its kind in the world.','surprise-timeline.html','See the timeline'],
  ['Two checks from Bugsy Siegel to Del Webb bounced. They totaled $150,000.','surprise-follow-the-money.html','Read about it'],
  ['There are slightly more kids in Surprise than people 65 and older.','surprise-neighborhoods.html','See the neighborhoods'],
  ['The original paperwork spelled it Surprize, with a z.','surprise-answers.html','More answers'],
  ['A World War II airfield with four runways once sat where the city center is today.','surprise-map.html','See it on the map']];
  let k=-1; me.onclick=()=>{k=(k+1)%F.length;$('#fact').textContent=F[k][0];$('#flink').href=F[k][1];$('#flink').textContent=F[k][2]};
}
const press=(box,b)=>box.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));
const map=$('#map');
if(map){
  const pins=[...map.querySelectorAll('.pin')], items=[...document.querySelectorAll('#plist li')];
  const pick=(i,go)=>{pins.forEach(p=>p.classList.toggle('on',p.dataset.i===i));items.forEach(l=>{const on=l.dataset.i===i;l.classList.toggle('on',on);if(on&&go)l.scrollIntoView({block:'center',behavior:calm?'auto':'smooth'})})};
  pins.forEach(p=>{p.onclick=()=>pick(p.dataset.i,true);p.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(p.dataset.i,true)}}});
  items.forEach(l=>l.querySelector('button').onclick=()=>pick(l.dataset.i,false));
  $('#era').onclick=e=>{const b=e.target.closest('button');if(!b)return;press($('#era'),b);const v=b.dataset.e;pins.forEach(p=>p.classList.toggle('off',!!v&&!p.classList.contains(v)));items.forEach(l=>l.hidden=!!v&&!l.classList.contains(v))};
}
const th=$('#theme');
if(th) th.onclick=e=>{const b=e.target.closest('button');if(!b)return;press(th,b);document.querySelectorAll('.tl.long li').forEach(l=>l.hidden=!!b.dataset.e&&!l.classList.contains(b.dataset.e))};
}
