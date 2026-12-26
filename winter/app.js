// 冬天版：行程、記帳、行前準備。資料都在資料庫裡，這份程式不含任何個人行程。
{
const $=i=>document.getElementById(i),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const line='fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
const pin=`<svg viewBox="0 0 24 24" ${line} stroke-width="2.4"><path d="M12 22C5 14 4 12 4 9.5a8 8 0 0 1 16 0C20 12 19 14 12 22z"/><circle cx="12" cy="9.5" r="2.6"/></svg>`;
const bin=`<svg viewBox="0 0 24 24" ${line} stroke-width="2.2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>`;
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const DEMO=window.TRIP_DEMO,CFG=window.TRIP_CFG||{};
let S=null,ver=-1,ops=[],busy=false,off=false,day=0,edit=null;
const id=DEMO?'':(location.hash.match(/t=([0-9a-f-]{36})/)||[])[1]||store.get('winter-id')||'';

// ── 同步：每個動作是一個小指令，存的時候套在最新資料上，兩個人同時改也不會互相蓋掉 ──
const apply=(d,o)=>{const L=d[o.k],i=L.findIndex(x=>x.id==o.id);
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
const act=(...o)=>{o.forEach(x=>{apply(S,x);ops.push(x)});if(DEMO)ops=[];keep();draw();status();flush()};
const status=()=>document.querySelectorAll('[data-sync]').forEach(e=>{e.textContent=DEMO?'樣子頁，這裡改的不會存':off?(ops.length?`沒有網路，有 ${ops.length} 個修改連上後會自動存`:'沒有網路，顯示的是上次的資料'):ops.length?'存檔中':'已同步，兩個人都看得到';e.className='sync'+(DEMO||off||ops.length?' w':'')});
const fail=e=>{document.querySelector('main').hidden=true;$('msg').hidden=false;$('msg').textContent=!id||e?.message=='none'?'請用完整的私密連結打開這一頁。':'現在連不上資料，請檢查網路後重新整理。'};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);

// ── 每日行程 ──
const url=p=>`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p[1])}&query_place_id=${encodeURIComponent(p[2])}`;
const drawDay=()=>{const D=S.days[day];
  $('dates').innerHTML=S.days.map((d,i)=>`<li class="${i==day?'on':''}"><button data-d="${i}" ${i==day?'aria-current="date"':''}><i></i><b>${esc(d[0])}</b><small>週${esc(d[1])}</small></button></li>`).join('');
  $('dd').textContent=`${D[0]} 星期${D[1]}`;$('dt').textContent=D[2];$('daypic').innerHTML=svg(D[3]);
  $('tl').innerHTML=D[4].map(([a,b,t,m,k,ps,c])=>`<li><time>${esc(a)}${b?`<small>–${esc(b)}</small>`:''}</time><div class="dot" style="--d:${esc(c)}"></div><article class="box card"><div class="pic">${svg(k)}</div><div class="tx"><h3><span>${esc(t)}</span></h3>${m?`<p class="note">${esc(m)}</p>`:''}<div class="maps">${ps.map(x=>`<a href="${esc(url(S.places[x]))}" target="_blank" rel="noopener">${pin}<span>${esc(S.places[x][0])}</span></a>`).join('')}</div></div></article></li>`).join('')};
$('dates').onclick=e=>{const b=e.target.closest('button');if(!b)return;day=+b.dataset.d;drawDay();$('dates').querySelector(`[data-d="${day}"]`).focus({preventScroll:true});scrollTo(0,0)};

// ── 分頁 ──
const show=v=>{for(const x of['day','money','prep'])$(x).hidden=x!=v;document.querySelectorAll('nav button').forEach(e=>e.dataset.v==v?e.setAttribute('aria-current','page'):e.removeAttribute('aria-current'));store.set('winter-tab',v);scrollTo(0,0)};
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
const drawPrep=()=>{const P=S.prep,d=P.filter(x=>x.done).length,n=P.length,foc=document.activeElement?.dataset?.c;$('pn').textContent=`${d} / ${n}`;$('pb').style.width=(n?d/n*100:0)+'%';$('pt').textContent=n&&d==n?'都準備好了':`還有 ${n-d} 件`;
  $('pl').innerHTML=P.map(x=>`<li><label class="chk"><input type="checkbox" data-c="${esc(x.id)}" ${x.done?'checked':''}><span>${esc(x.t)}</span></label><button class="del" data-x="${esc(x.id)}" aria-label="刪除 ${esc(x.t)}">${bin}</button></li>`).join('')||'<li>還沒有準備事項</li>';
  if(foc)[...$('pl').querySelectorAll('input')].find(e=>e.dataset.c==foc)?.focus({preventScroll:true})};
$('pl').onchange=e=>act({k:'prep',op:'set',id:e.target.dataset.c,v:{done:+e.target.checked}});
$('pl').onclick=e=>{const b=e.target.closest('[data-x]');if(b)del('prep',b.dataset.x,'刪掉一項了')};
$('pf').onsubmit=e=>{e.preventDefault();const t=$('pi').value.trim();if(t){act({k:'prep',op:'add',id:uid(),at:1e9,v:{t,done:0}});$('pi').value=''}};

const draw=()=>{document.title=S.title;$('ti').textContent=S.title;$('td').textContent=S.dates;document.querySelectorAll('[data-nm]').forEach(e=>e.textContent=S.names[e.dataset.nm]+(e.dataset.suf||''));drawDay();drawMoney();drawPrep();document.querySelector('main').hidden=false;$('msg').hidden=true};
const start=()=>{const d=Math.floor((new Date()-new Date(S.start+'T00:00'))/864e5);if(d>=0&&d<S.days.length)day=d};
$('logo').innerHTML=logo;show(store.get('winter-tab')||'day');
if(DEMO){S=DEMO;start();draw();status()}
else if(!id)fail();
else{store.set('winter-id',id);if(!location.hash.includes(id))history.replaceState(null,'','#t='+id);
  const c=store.get('winter-'+id);if(c?.S){({S,ver,ops}=c);start();draw();flush()}else flush().then(()=>{if(S){start();drawDay()}});
  setInterval(()=>document.hidden||flush(),6000);addEventListener('online',flush);addEventListener('visibilitychange',()=>document.hidden||flush());addEventListener('hashchange',()=>location.reload())}
}
