// 冬天版：行程、記帳、行前準備。資料都在資料庫裡，這份程式不含任何個人行程。
{
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const line='fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
const pin=`<svg viewBox="0 0 24 24" ${line} stroke-width="2.4"><path d="M12 22C5 14 4 12 4 9.5a8 8 0 0 1 16 0C20 12 19 14 12 22z"/><circle cx="12" cy="9.5" r="2.6"/></svg>`;
const bin=`<svg viewBox="0 0 24 24" ${line} stroke-width="2.2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>`;
const talk=`<svg viewBox="0 0 24 24" ${line} stroke-width="2"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/></svg>`;
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const DEMO=window.TRIP_DEMO,CFG=window.TRIP_CFG||{};
let S=null,ver=-1,ops=[],busy=false,off=false,day=0,edit=null;
const id=DEMO?'':(location.hash.match(/t=([0-9a-f-]{36})/)||[])[1]||store.get('winter-id')||'';

// ── 同步：每個動作是一個小指令，存的時候套在最新資料上，兩個人同時改也不會互相蓋掉 ──
const apply=(d,o)=>{const L=d[o.k]??=[],i=L.findIndex(x=>x.id==o.id);
  if(o.op=='del'){if(i>=0)L.splice(i,1)}else if(i>=0)L[i]={...L[i],...o.v};else if(o.op=='add')L.splice(Math.min(o.at??0,L.length),0,{id:o.id,...o.v})};
const keep=()=>{if(!DEMO)store.set('winter-'+id,{S,ver,ops})};
const rpc=async(f,b)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);try{const r=await fetch(`${CFG.url}/rest/v1/rpc/${f}`,{method:'POST',signal:c.signal,headers:{'Content-Type':'application/json',apikey:CFG.key,Authorization:'Bearer '+CFG.key},body:JSON.stringify(b)});if(!r.ok)throw Error(f+' '+r.status);return await r.json()}finally{clearTimeout(t)}};
const pull=async()=>{const r=(await rpc('get_trip',{p_id:id}))[0];if(!r)throw Error('none');ver=r.version;return r.data};
const flush=async()=>{if(DEMO||busy)return;busy=true;try{
  let base=null;
  while(ops.length){const n=ops.length;base=await pull();ops.slice(0,n).forEach(o=>apply(base,o));
    const v=await rpc('save_trip',{p_id:id,p_data:base,p_expected:ver});if(v<0)continue;ver=v;ops.splice(0,n)}
  if(!base&&!S)base=await pull();
  else if(!base){const v=await rpc('get_trip_version',{p_id:id});if(v!=ver)base=await pull()}
  off=false;if(base){ops.forEach(o=>apply(base,o));S=base;draw()}
}catch(e){off=true;if(!S)fail(e)}finally{busy=false;keep();status();if(ops.length&&!off)flush()}};
const act=(...o)=>{nt.blur();o.forEach(x=>{apply(S,x);ops.push(x)});if(DEMO)ops=[];keep();draw();status();flush()};
const status=()=>document.querySelectorAll('[data-sync]').forEach(e=>{e.textContent=DEMO?'樣子頁，這裡改的不會存':off?(ops.length?`沒有網路，有 ${ops.length} 個修改連上後會自動存`:'沒有網路，顯示的是上次的資料'):ops.length?'存檔中':'已同步，兩個人都看得到';e.className='sync'+(DEMO||off||ops.length?' w':'')});
const fail=e=>{document.querySelector('main').hidden=true;$('msg').hidden=false;$('msg').textContent=!id||e?.message=='none'?'請用完整的私密連結打開這一頁。':'現在連不上資料，請檢查網路後重新整理。'};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

// ── 筆記：行程和準備事項共用。S.notes 每則是 {id, p:哪一項, by:v|f, t, d:時間}。這支手機是誰，選一次就記住 ──
const nf=$('nf'),nt=$('nt');let open=null,late=false,en=null; // en＝正在改的那則筆記
// 網址變成連結，中文字不算進網址
const link=t=>t.split(/(https?:\/\/[^\s<>"'\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]+)/).map((x,i)=>{if(i%2==0)return esc(x);
  const u=x.replace(/[.,;:!?)\]]+$/,'');let n=u.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,'');try{n=decodeURI(n)}catch{}
  return `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n.length>32?n.slice(0,31)+'…':n)}</a>${esc(x.slice(u.length))}`}).join('');
let sel=null; // 點自己的筆記才會出現「刪除」
const notes=p=>{const me=store.get('winter-me');return (S.notes||[]).filter(m=>m.p==p).map(m=>{const t=new Date(m.d),my=m.by==me,i=esc(m.id);return `<div class="nt" ${my?`data-s="${i}" tabindex="0"`:''}><b class="who ${m.by=='f'?'f':'v'}">${esc(S.names[m.by]||'')}</b><span class="t">${link(m.t)} <small>${t.getMonth()+1}/${t.getDate()}</small></span></div>${my?`<div class="rm" ${sel==m.id?'':'hidden'}><button data-n="${i}">編輯</button><button data-m="${i}">刪除</button></div>`:''}`}).join('')};
document.addEventListener('keydown',e=>{if(e.key=='Enter'&&e.target.matches?.('[data-s]'))e.target.click()});
document.addEventListener('click',e=>{if(e.target.closest('.st a,.nt a'))return;const b=e.target.closest('[data-s]'),v=b&&b.dataset.s!=sel?b.dataset.s:null;if(v==sel)return;sel=v;document.querySelectorAll('[data-s]').forEach(x=>{const on=x.dataset.s==sel;x.nextElementSibling.hidden=!on})});
// 正在打字時先不重畫，免得中文輸入被打斷；重畫後把輸入框放回原本那一項
const paint=f=>{const typing=document.activeElement==nt;if(typing&&nt.value){late=true;return}nf.remove();f();const at=open&&[...document.querySelectorAll('[data-p]')].find(e=>e.dataset.p==open);nf.hidden=!at;if(at){at.append(nf);if(typing)nt.focus({preventScroll:true})}};
nt.onblur=()=>setTimeout(()=>{if(late){late=false;drawDay();drawPrep();drawMemo()}},400);
nf.onchange=e=>{if(e.target.name=='me')store.set('winter-me',e.target.value)};
nf.onsubmit=e=>{e.preventDefault();const t=nt.value.trim(),by=nf.elements.me.value,p=open,x=en;if(!t||!by||!p)return;if(!x)store.set('winter-me',by);nt.value='';open=en=sel=null;act(x?{k:'notes',op:'set',id:x,v:{t}}:{k:'notes',op:'add',id:uid(),at:1e9,v:{p,by,t,d:Date.now()}})};
const compose=(p,x)=>{nt.blur();open=p;en=x?.id||null;late=false;nt.value=x?x.t:'';const me=x?x.by:store.get('winter-me');if(me)nf.elements.me.value=me;nf.firstChild.hidden=!!x;nf.querySelector('.btn').textContent=x?'改好了':'送出';drawDay();drawPrep();drawMemo();if(open)nt.focus()};
const noteClick=e=>{const m=e.target.closest('[data-m]'),o=e.target.closest('[data-o]'),n=e.target.closest('[data-n]');
  if(m){if(en==m.dataset.m)compose(null);del('notes',m.dataset.m,'刪掉筆記了')}
  else if(n){const x=S.notes.find(y=>y.id==n.dataset.n);if(x)compose(x.p,x)}
  else if(o)compose(open==o.dataset.o&&!en?null:o.dataset.o)};

// ── 每日行程 ──
const url=p=>`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p[1])}&query_place_id=${encodeURIComponent(p[2])}`;
const drawDay=()=>paint(()=>{const D=S.days[day];
  $('dates').innerHTML=S.days.map((d,i)=>`<li class="${i==day?'on':''}"><button data-d="${i}" ${i==day?'aria-current="date"':''}><i></i><b>${esc(d[0])}</b><small>週${esc(d[1])}</small></button></li>`).join('');
  $('mini').firstChild.innerHTML=S.days.map((d,i)=>`<button data-d="${i}" ${i==day?'aria-current="date"':''}><span><b>${esc(d[0])}</b> ${esc(d[1])}</span></button>`).join('');
  $('dd').textContent=`${D[0]} 星期${D[1]}`;$('dt').textContent=D[2];$('daypic').innerHTML=svg(D[3]);
  $('tl').innerHTML=D[4].map(([a,b,t,m,k,ps,c,n])=>{const N=notes(n);return `<li><time>${esc(a)}${b?`<small>–${esc(b)}</small>`:''}</time><div class="dot" style="--d:${esc(c)}"></div><article class="box card${N?' has':''}" data-p="${esc(n)}"><div class="pic">${svg(k)}</div><div class="tx"><h3><span>${esc(t)}</span></h3>${m?`<p class="note">${esc(m)}</p>`:''}${N?`</div><div class="ns">${N}</div><div class="mw">`:''}<div class="maps">${ps.map(x=>`<a href="${esc(url(S.places[x]))}" target="_blank" rel="noopener">${pin}<span>${esc(S.places[x][0])}</span></a>`).join('')}</div></div><button class="del cm" data-o="${esc(n)}" aria-expanded="${open==n}" aria-label="在 ${esc(t)} 加筆記">${talk}</button></article></li>`}).join('')});
$('tl').onclick=noteClick;
$('dates').onclick=e=>{const b=e.target.closest('button');if(!b)return;nt.blur();day=+b.dataset.d;drawDay();$('dates').querySelector(`[data-d="${day}"]`).focus({preventScroll:true});scrollTo(0,0)};

// 往下滑：標題收起來，分頁留著，大日期被蓋住時換成一排小日期（電腦版的日期本來就固定在左邊，不用換）
const hd=document.querySelector('header'),MINI=46;
const bar=()=>{const phone=innerWidth<900,big=$('dates').getBoundingClientRect();hd.style.top=phone?-hd.querySelector('nav').offsetTop+'px':'';
  const on=phone&&big.height>0&&big.bottom<hd.getBoundingClientRect().bottom+MINI;$('mini').hidden=!on;hd.classList.toggle('m',on)};
addEventListener('scroll',bar,{passive:true});addEventListener('resize',bar);document.fonts?.ready.then(bar);
$('mini').onclick=e=>{const b=e.target.closest('button');if(!b)return;nt.blur();day=+b.dataset.d;drawDay();const c=document.querySelector('.day');
  scrollTo(0,scrollY+c.getBoundingClientRect().top-(hd.offsetHeight-hd.querySelector('nav').offsetTop)-MINI-18);bar();$('mini').querySelector(`[data-d="${day}"]`)?.focus({preventScroll:true})};

// ── 分頁 ──
const show=v=>{for(const x of['day','money','prep','memo'])$(x).hidden=x!=v;document.querySelectorAll('nav button').forEach(e=>e.dataset.v==v?e.setAttribute('aria-current','page'):e.removeAttribute('aria-current'));store.set('winter-tab',v);if(v=='memo'&&!$('qf').querySelector('[name=me2]:checked')){const me=store.get('winter-me');if(me)$('qf').elements.me2.value=me}scrollTo(0,0);bar()};
document.querySelectorAll('nav button').forEach(e=>e.onclick=()=>show(e.dataset.v));

let undo,tm;const toast=(t,f)=>{undo=f;$('toast').firstChild.textContent=t;$('toast').hidden=false;clearTimeout(tm);tm=setTimeout(()=>$('toast').hidden=true,6000)};
$('toast').lastChild.onclick=()=>{undo();$('toast').hidden=true};
const del=(k,i,t)=>{const x=S[k].find(y=>y.id==i),at=S[k].indexOf(x);act({k,op:'del',id:i});toast(t,()=>{const{id:_,...v}=x;act({k,op:'add',id:i,at,v})})};

// ── 記帳 ──
const CAT={吃喝:'kaprao',飲料:'tea',交通:'car',逛街:'shop',按摩:'massage',住宿:'hotel',其他:'cash'};
const bt=n=>'฿'+(Math.round(n*100)/100).toLocaleString('en-US');
$('mc').innerHTML=Object.keys(CAT).map(c=>`<option>${c}</option>`).join('');
const drawMoney=()=>{const N=S.names;let T=0,sh={v:0,f:0},pd={v:0,f:0};for(const{a,by,fo}of S.money){T+=a;pd[by]+=a;if(fo=='b'){sh.v+=a/2;sh.f+=a/2}else sh[fo]+=a}
  const o=Math.round((pd.v-sh.v)*100)/100;$('tot').textContent=bt(T);$('sv').textContent=bt(sh.v);$('sf').textContent=bt(sh.f);
  $('settle').textContent=!S.money.length?'還沒有花費':o?`${o>0?N.f:N.v} 要給 ${o>0?N.v:N.f} ${bt(Math.abs(o))}`:'兩個人剛好打平';
  $('ml').innerHTML=S.money.map(x=>`<li><div class="tile">${svg(CAT[x.c]||'cash')}</div><button class="g" data-e="${esc(x.id)}"><b>${esc(x.n)}</b><small>${esc(N[x.by])} 先付・${x.fo=='b'?'平分':'算 '+esc(N[x.fo])+' 的'}</small></button><span class="amt">${bt(x.a)}</span><button class="del" data-x="${esc(x.id)}" aria-label="刪除 ${esc(x.n)}">${bin}</button></li>`).join('')||'<li>記下第一筆，就會出現在這裡</li>'};
const editing=x=>{edit=x;$('mb').textContent=x?'改好了':'＋ 記一筆';$('mx').hidden=!x;const f=$('mf');$('mn').value=x?x.n:'';$('ma').value=x?x.a:'';if(x){$('mc').value=x.c;f.elements.by.value=x.by;f.elements.for.value=x.fo;f.scrollIntoView({block:'center'});$('mn').focus({preventScroll:true})}};
$('ml').onclick=e=>{const d=e.target.closest('[data-x]'),g=e.target.closest('[data-e]');if(d){if(edit?.id==d.dataset.x)editing(null);del('money',d.dataset.x,'刪掉一筆了')}else if(g)editing(S.money.find(x=>x.id==g.dataset.e))};
$('mx').onclick=()=>editing(null);
$('mf').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),n=$('mn').value.trim(),a=+$('ma').value;if(!n||!(a>0))return;const v={n,c:$('mc').value,a,by:f.get('by'),fo:f.get('for')};act(edit?{k:'money',op:'set',id:edit.id,v}:{k:'money',op:'add',id:uid(),v});editing(null)};

// ── 行前準備 ──
const drawPrep=()=>paint(()=>{const P=S.prep,d=P.filter(x=>x.done).length,n=P.length,foc=document.activeElement?.dataset?.c;$('pn').textContent=`${d} / ${n}`;$('pb').style.width=(n?d/n*100:0)+'%';$('pt').textContent=n&&d==n?'都準備好了':`還有 ${n-d} 件`;
  $('pl').innerHTML=P.map(x=>`<li data-p="${esc(x.id)}"><label class="chk"><input type="checkbox" data-c="${esc(x.id)}" ${x.done?'checked':''}><span>${esc(x.t)}</span></label><button class="del cm" data-o="${esc(x.id)}" aria-expanded="${open==x.id}" aria-label="在 ${esc(x.t)} 加筆記">${talk}</button><button class="del" data-x="${esc(x.id)}" aria-label="刪除 ${esc(x.t)}">${bin}</button>${notes(x.id)}</li>`).join('')||'<li>還沒有準備事項</li>';
  if(foc)[...$('pl').querySelectorAll('input')].find(e=>e.dataset.c==foc)?.focus({preventScroll:true})});
$('pl').onchange=e=>{const c=e.target.dataset.c;if(c)act({k:'prep',op:'set',id:c,v:{done:+e.target.checked}})};
$('pl').onclick=e=>{const b=e.target.closest('[data-x]');if(b)del('prep',b.dataset.x,'刪掉一項了');else noteClick(e)};
$('pf').onsubmit=e=>{e.preventDefault();const t=$('pi').value.trim();if(t){act({k:'prep',op:'add',id:uid(),at:1e9,v:{t,done:0}});$('pi').value=''}};

// ── 筆記區：S.memo 每張是 {id, by:v|f, t, d:時間} ──
const qf=$('qf'),qt=$('qt');let qe=null; // qe＝正在改的那張
const drawMemo=()=>paint(()=>{const me=store.get('winter-me'),L=S.memo||[],one=m=>{const t=new Date(m.d),my=m.by==me,i=esc(m.id);
    return `<div class="st ${m.by=='f'?'f':'v'}" data-p="${i}"><div class="bd" ${my?`data-s="${i}" tabindex="0"`:''}><p>${link(m.t)}</p></div>${my?`<div class="rm" ${sel==m.id?'':'hidden'}><button data-qn="${i}">編輯</button><button data-qm="${i}">刪除</button></div>`:''}<div class="ft"><small><b>${esc(S.names[m.by]||'')}</b> ${t.getMonth()+1}/${t.getDate()}</small><button class="del cm" data-o="${i}" aria-expanded="${open==m.id}" aria-label="在這張便條留言">${talk}</button></div>${notes(m.id)}</div>`};
  $('ql').innerHTML=L.length?[0,1].map(c=>`<div>${L.filter((_,i)=>i%2==c).map(one).join('')}</div>`).join(''):'<p class="hint">還沒有便條，寫下第一張吧。</p>'});
const memoEdit=x=>{qe=x?.id||null;qt.value=x?x.t:'';const me=x?x.by:store.get('winter-me');if(me)qf.elements.me2.value=me;qf.querySelector('.pick').hidden=!!x;$('qb').textContent=x?'改好了':'＋ 貼上便條';$('qx').hidden=!x;if(x){qf.scrollIntoView({block:'center'});qt.focus({preventScroll:true})}};
qf.onchange=e=>{if(e.target.name=='me2'){store.set('winter-me',e.target.value);drawMemo()}};
qf.onsubmit=e=>{e.preventDefault();const t=qt.value.trim(),by=qf.elements.me2.value,x=qe;if(!t||!by)return;if(!x)store.set('winter-me',by);sel=null;act(x?{k:'memo',op:'set',id:x,v:{t}}:{k:'memo',op:'add',id:uid(),v:{by,t,d:Date.now()}});qt.blur();memoEdit(null)};
$('qx').onclick=()=>memoEdit(null);
$('ql').onclick=e=>{const m=e.target.closest('[data-qm]'),n=e.target.closest('[data-qn]');if(m){if(qe==m.dataset.qm)memoEdit(null);del('memo',m.dataset.qm,'刪掉一張便條了')}else if(n){const x=S.memo.find(y=>y.id==n.dataset.qn);if(x)memoEdit(x)}else noteClick(e)};

const draw=()=>{document.title=S.title;$('ti').textContent=S.title;$('td').textContent=S.dates;document.querySelectorAll('[data-nm]').forEach(e=>e.textContent=(e.dataset.pre||'')+S.names[e.dataset.nm]+(e.dataset.suf||''));drawDay();drawMoney();drawPrep();drawMemo();document.querySelector('main').hidden=false;$('msg').hidden=true;bar()};
const start=()=>{const d=Math.floor((new Date()-new Date(S.start+'T00:00'))/864e5);if(d>=0&&d<S.days.length)day=d};
$('logo').innerHTML=logo;show(store.get('winter-tab')||'day');
if(DEMO){S=DEMO;start();draw();status()}
else if(!id)fail();
else{store.set('winter-id',id);if(!location.hash.includes(id))history.replaceState(null,'','#t='+id);
  const c=store.get('winter-'+id);if(c?.S){({S,ver,ops}=c);start();draw();flush()}else flush().then(()=>{if(S){start();drawDay()}});
  setInterval(()=>document.hidden||flush(),6000);addEventListener('online',flush);addEventListener('visibilitychange',()=>document.hidden||flush());addEventListener('hashchange',()=>location.reload())}
}
