'use strict';
const reader = window.dailyReader;
const sitePath = path => reader ? reader.link(path) : path;
const main=document.getElementById('content'), pathname=reader ? reader.pathname : location.pathname;
const names={am:'盘前机会',pm:'盘后总结'}, markets={sh:'沪市',sz:'深市',bj:'北交所'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=u=>{try{const v=new URL(u.startsWith('/')?sitePath(u):u,location.origin);return v.protocol==='https:'||v.origin===location.origin?v.href:'#'}catch{return '#'}};
const href=(e)=>sitePath('/issue/'+e.date+'/'+e.slot);
const dayText=(date)=>new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long',timeZone:'Asia/Shanghai'}).format(new Date(date+'T00:00:00+08:00'));
const fmt=v=>Number.isInteger(v)?String(v):v.toFixed(2);
const stockNames=Object.create(null);
async function loadStockNames(codes){
 await Promise.all([...new Set(codes)].filter(c=>!stockNames[c]).map(async c=>{
  try{const rows=await get('/api/search?q='+encodeURIComponent(c));const exact=rows.find(row=>row.code===c);if(exact)stockNames[c]=exact.name}catch{}
 }));
}
async function get(url,options){if(reader)return reader.get(url,options);const r=await fetch(url,options);const b=await r.json();if(!r.ok)throw Error(b.error||'暂时无法取得资料');return b}
function sourceLinks(rows){return !rows?.length?'':'<div class="sources">'+rows.map(([text,url])=>'<a href="'+esc(safeUrl(url))+'" target="_blank" rel="noopener noreferrer">'+esc(text)+'</a>').join('')+'</div>'}
function setNav(key){document.querySelector('[data-nav="'+key+'"]').setAttribute('aria-current','page')}
function chart(c){if(!c)return '';const last=c.points.at(-1),max=Math.max(0.01,...c.points.map(p=>p[1]));
 return '<figure class="chart" style="margin:0" aria-label="'+esc(c.title)+'"><div class="line-head"><b>'+esc(c.title)+'</b><small>'+esc(c.points[0][0])+' — '+esc(last[0])+'</small></div><div class="hero-num"><strong>'+esc(fmt(last[1]))+'</strong><span>'+esc(c.unit)+'</span></div><div class="plot">'+c.points.map(([day,n],i)=>'<div class="col '+(i===c.points.length-1?'last':'')+'" style="height:'+Math.max(1,Math.round(82*n/max))+'%" title="'+esc(day)+' '+esc(n)+'"><span>'+esc(fmt(n))+'</span></div>').join('')+'</div><div class="xaxis">'+c.points.map(([day])=>'<span>'+esc(day)+'</span>').join('')+'</div><figcaption class="chart-note">单位：'+esc(c.unit)+(c.refs?.[0]?' · <a href="'+esc(safeUrl(c.refs.at(-1)[1]))+'" target="_blank" rel="noopener noreferrer">数据来源</a>':'')+'</figcaption></figure>'}
function stockLink(c){return '<a class="chip" href="'+sitePath('/stocks?code='+encodeURIComponent(c))+'">'+esc(stockNames[c]||'查股')+' '+esc(c)+'</a>'}
function copyButton(){return '<button type="button" class="action copy"><span class="copyicon" aria-hidden="true"></span>复制全文＋本期链接</button>'}
function issueClock(e){
 const regular=e.slot==='am'?'08:00':'20:00';
 const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e.cutoffTime)?e.cutoffTime:regular;
 return time+' 资料截点'+(e.preliminary?' · 收盘版':e.review?' · 回溯版':'');
}
function copyText(e){return [e.date+' '+names[e.slot]+'｜'+e.title,'北京时间 '+issueClock(e),e.lead,...e.sections.map(s=>s.title+'\n'+s.body),'本期链接 '+location.origin+href(e)].join('\n\n')}
async function copyReport(e){const text=copyText(e);try{await navigator.clipboard.writeText(text);toast('全文和本期链接已复制')}catch{const box=document.getElementById('plain');box.value=text;const d=document.getElementById('copy-dialog');if(typeof d.showModal==='function')d.showModal();else d.setAttribute('open','');box.focus();box.select()}}
let toastId;function toast(msg){const el=document.getElementById('toast');el.textContent=msg;clearTimeout(toastId);toastId=setTimeout(()=>el.textContent='',2400)}
document.getElementById('close-dialog').onclick=()=>{const d=document.getElementById('copy-dialog');if(typeof d.close==='function')d.close();else d.removeAttribute('open')};
function rowList(list){return list.map(e=>'<a class="archive-row" href="'+href(e)+'"><time>'+esc(e.date)+'</time><span class="type">'+names[e.slot]+'</span><strong>'+esc(e.title)+'</strong></a>').join('')}
async function renderIssue(){
 setNav('issue');const parts=pathname.split('/'),query=parts[1]==='issue'?'?date='+parts[2]+'&slot='+parts[3]:'';
 const [e,list]=await Promise.all([get('/api/issue'+query),get('/api/editions')]);
 document.title=e.title+'｜每日股市';
 await loadStockNames(e.sections.flatMap(s=>s.stocks));
 const counterpart=slot=>list.items.find(x=>x.date===e.date&&x.slot===slot)||list.items.find(x=>x.date<e.date&&x.slot===slot);
 const switcher=['am','pm'].map(s=>{if(s===e.slot)return '<span class="on" style="background:var(--ink);color:white" aria-current="true">'+names[s]+'</span>';const x=counterpart(s);return x?'<a href="'+href(x)+'" title="'+esc(x.date)+' '+names[s]+'">'+names[s]+(x.date===e.date?'':' · 上期')+'</a>':'<span aria-disabled="true">'+names[s]+'待刊</span>'}).join('');
 const sidebar=(e.facts.length?'<section class="aside-block"><h2>本期数字</h2>'+e.facts.map(f=>'<div class="metric"><span>'+esc(f.label)+'</span><b>'+esc(f.value)+'</b><small>'+esc(f.note)+'</small></div>').join('')+'</section>':'')+(e.market?.length?'<section class="aside-block"><h2>指数收盘</h2><div class="meta">'+esc(e.marketDate)+'</div>'+e.market.map(([n,v,d])=>'<div class="ticker"><span>'+esc(n)+'</span><strong>'+esc(v)+'</strong><b class="'+(/^[−-]/.test(d)?'down':'up')+'">'+esc(d)+'</b></div>').join('')+'</section>':'')+'<section class="aside-block"><h2>个股查询</h2><form action="'+sitePath('/stocks')+'" class="searchline"><input name="q" aria-label="股票名称或代码" placeholder="股票名称或代码" required maxlength="32"><button class="small-btn">查询</button></form></section>';
 main.innerHTML='<div class="issue-tools"><div class="switch">'+switcher+'</div><time class="date">'+esc(dayText(e.date))+'</time></div><section class="front"'+(!e.chart?' style="display:block"':'')+'><div class="front-copy"><div class="eyeline">'+names[e.slot]+'</div><h1>'+e.title.split(/(?<=[，、。？！])/u).map(t=>t.length<=13?'<span class="title-phrase">'+esc(t)+'</span>':esc(t)).join('')+'</h1><p class="intro">'+esc(e.lead)+'</p><div class="copyline">'+copyButton()+'<span class="meta">'+esc(issueClock(e))+'</span></div></div>'+chart(e.chart)+'</section><div class="section-grid"><article><div class="line-head"><h2 class="rule-title">'+(e.slot==='am'?'开盘观察':'收盘复盘')+'</h2></div>'+e.sections.map(s=>'<section class="story-item"><h3>'+esc(s.title)+'</h3><p>'+esc(s.body)+'</p>'+(s.stocks.length?'<div class="stockchips">'+s.stocks.map(stockLink).join('')+'</div>':'')+sourceLinks(s.refs)+'</section>').join('')+sourceLinks(e.refs)+'<div class="copyline">'+copyButton()+'</div></article><aside>'+sidebar+'</aside></div>';
 main.querySelectorAll('.copy').forEach(b=>b.onclick=()=>copyReport(e));
}
async function renderArchive(){
 setNav('archive');let data=await get('/api/editions'),filter='all';let entries=data.items;
 main.innerHTML='<div class="page-top"><div class="eyeline">日报档案</div><h1 class="page-title">往期日报</h1></div><div class="switch" id="filters"></div><div class="archive-list" id="archive-list"></div><button class="outline" id="more">更早日报</button>';
 const filters=document.getElementById('filters'),more=document.getElementById('more');
 function draw(){filters.innerHTML=['all','am','pm'].map(s=>'<a href="#" data-f="'+s+'" class="'+(s===filter?'on':'')+'">'+(names[s]||'全部')+'</a>').join('');document.getElementById('archive-list').innerHTML=rowList(entries.filter(e=>filter==='all'||e.slot===filter))||'<p class="empty">暂时没有这个版次。</p>';more.hidden=!data.cursor;more.style.display=data.cursor?'':'none'}
 filters.onclick=ev=>{const t=ev.target.closest('[data-f]');if(t){ev.preventDefault();filter=t.dataset.f;draw()}};
 more.onclick=async()=>{more.disabled=true;try{data=await get('/api/editions?cursor='+encodeURIComponent(data.cursor));const seen=new Set(entries.map(href));entries.push(...data.items.filter(e=>!seen.has(href(e))));draw()}catch(e){toast(e.message)}finally{more.disabled=false}};draw();
}
async function renderStocks(){
 setNav('stocks');const par=new URLSearchParams(location.search);const q=par.get('q')||'';const code=par.get('code')||'';
 main.innerHTML='<div class="stock-main"><div class="page-top"><div class="eyeline">沪 · 深 · 京</div><h1 class="page-title">个股查询</h1><p>查公告、看行情，继续追问个股异动。</p></div><form id="lookup" class="searchline"><input id="stock-q" aria-label="证券名称、代码或拼音首字母" maxlength="32" placeholder="证券名称、代码或拼音首字母" autocomplete="off"><button class="action">查询</button></form><div id="matches" aria-live="polite"></div><section id="card" aria-live="polite"></section></div>';
 const input=document.getElementById('stock-q'),matches=document.getElementById('matches'),target=document.getElementById('card');let ticket=0,stockTicket=0,timer;
 async function search(value){const id=++ticket;if(!value){matches.innerHTML='';return}try{const rows=await get('/api/search?q='+encodeURIComponent(value));if(ticket!==id)return;matches.innerHTML=rows.length?'<div class="search-results">'+rows.map(r=>'<a class="result" href="'+sitePath('/stocks?code='+r.code)+'"><b>'+esc(r.name)+'</b><span>'+markets[r.market]+' · '+r.code+'</span></a>').join('')+'</div>':'<p class="empty">未找到证券，试试六位代码或完整简称。</p>'}catch(e){if(ticket===id)matches.textContent=e.message}}
 input.addEventListener('input',()=>{ticket++;clearTimeout(timer);timer=setTimeout(()=>search(input.value.trim()),240)});
 document.getElementById('lookup').onsubmit=ev=>{ev.preventDefault();clearTimeout(timer);const v=input.value.trim();if(/^\d{6}$/.test(v)){location.assign(sitePath('/stocks?code='+v));return}search(v)};
 if(q){input.value=q;await search(q)}
 if(!code&&!q){
  try{
   const issue=await get('/api/issue');
   const codes=[...new Set(issue.sections.slice(0,3).map(s=>s.stocks[0]).filter(Boolean))];
   await loadStockNames(codes);
   if(!input.value && codes.length)matches.innerHTML='<div class="quick"><span class="meta">本期热点代表股</span>'+codes.map(stockLink).join('')+'</div>';
  }catch{}
  return;
 }
 if(!code)return;const st=++stockTicket;target.innerHTML='<p class="empty">正在核对个股资料…</p>';
 let s;try{s=await get('/api/stock?code='+encodeURIComponent(code))}catch(e){target.textContent=e.message;return}if(st!==stockTicket)return;
 document.title=s.name+'｜个股查询 · 每日股市';input.value=s.name;
 const n=s.notices;
 target.innerHTML='<h2 class="stock-title">'+esc(s.name)+'</h2><p class="meta">'+markets[s.market]+' · '+s.code+(s.industry?'　'+esc(s.industry)+'（'+esc(s.industryPeriod)+'）':'')+'</p><div class="subnav"><a class="action" target="_blank" rel="noopener" href="'+esc(s.links.quote)+'">查看盘中行情</a><a class="outline" target="_blank" rel="noopener" href="'+esc(s.links.compare)+'">同行比较</a></div><p class="muted">盘中价格、成交额和更新时间见行情原页。</p>'+
 (s.links.tv?'<details class="stock-section" id="tv-panel"><summary>查看收盘走势图</summary><p class="meta">沪深市场 · 日线收盘数据</p><div id="tv-anchor"></div></details>':'')+'<section class="stock-section"><h2>异动线索</h2>'+(s.press.length?s.press.slice(0,3).map(a=>'<div class="news-item"><time>'+esc(a.at)+'</time><a target="_blank" rel="noopener" href="'+esc(safeUrl(a.url))+'">'+esc(a.title)+'</a></div>').join('')+'<p class="meta">报道时间为北京时间。盘后披露的消息用于下一交易日观察。</p>':'<p>目前没有查到带发布时间的个股报道，暂无法确认异动原因。</p>')+(reader?sourceLinks([['查看公司新闻原页','https://emweb.securities.eastmoney.com/PC_HSF10/NewsBulletin/Index?type=web&code='+s.market.toUpperCase()+s.code]]):'')+'</section>'+
 '<section class="stock-section"><h2>公告与披露</h2><p class="meta">'+(n.live?'已查询'+esc(n.source||'巨潮资讯'):'公告快照')+(n.asof?' · '+esc(n.asof):' · 暂未取得')+'</p>'+n.items.map(a=>'<div class="news-item"><time>'+esc(a.at||a.date)+'</time><a target="_blank" rel="noopener" href="'+esc(safeUrl(a.url))+'">'+esc(a.title)+'</a></div>').join('')+(!n.items.length?'<p>当前没有查到近期公告。</p>':'')+sourceLinks([['查看公司全部披露',s.links.disclose]])+'</section>'+
 '<section class="stock-section"><h2>日报中的观察</h2>'+(s.stories.length?s.stories.slice(0,2).map(a=>'<p><a href="'+href(a)+'">'+esc(a.date)+' '+names[a.slot]+' · '+esc(a.title)+'</a></p>').join(''):'<p class="muted">最近的日报尚未提到这只股票。</p>')+'</section>'+
 '<section class="stock-section"><h2>继续问这只股票</h2><div class="quick">'+['为什么出现异动？','最近有什么公告？','和同行怎么比？'].map(x=>'<button type="button" class="small-btn ask-chip">'+x+'</button>').join('')+'</div><ol class="chatlog" id="chat" aria-live="polite"></ol><form class="searchline follow" id="ask"><input id="question" maxlength="180" placeholder="输入你的问题" aria-label="追问这只股票" required><button class="action">提问</button></form></section>';
 const details=document.getElementById('tv-panel');if(details){details.addEventListener('toggle',()=>{if(!details.open||details.dataset.ready)return;details.dataset.ready='1';const target=document.getElementById('tv-anchor');target.innerHTML='<div class="tradingview-widget-container tv-box"><div class="tradingview-widget-container__widget"></div><div class="tradingview-widget-copyright tv-credit"><a target="_blank" rel="noopener nofollow" href="'+esc(s.links.tv)+'"><span class="blue-text">在 TradingView 查看 '+esc(s.name)+' 图表</span></a></div></div>';const js=document.createElement('script');js.async=true;js.src='https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js';js.textContent=JSON.stringify({symbol:(s.market==='sh'?'SSE:':'SZSE:')+s.code,width:'100%',height:215,locale:'zh_CN',dateRange:'12M',colorTheme:'light',isTransparent:false,autosize:false,largeChartUrl:s.links.tv});target.firstElementChild.append(js)})}
 const ask=document.getElementById('ask'),question=document.getElementById('question'),chat=document.getElementById('chat');
 let previous='';async function submit(q){if(!q||ask.dataset.busy)return;ask.dataset.busy='1';ask.querySelector('button').disabled=true;const entry=document.createElement('li');entry.innerHTML='<b>'+esc(q)+'</b><span>正在查找依据…</span>';chat.append(entry);question.value='';try{const result=await get('/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:s.code,q,previous})});previous=q;entry.innerHTML='<b>'+esc(q)+'</b>'+esc(result.text)+sourceLinks(result.refs)}catch(e){entry.querySelector('span').textContent=e.message}finally{delete ask.dataset.busy;ask.querySelector('button').disabled=false}}
 ask.onsubmit=event=>{event.preventDefault();submit(question.value.trim())};target.querySelectorAll('.ask-chip').forEach(b=>b.onclick=()=>submit(b.textContent));
}
(pathname==='/archive'?renderArchive():pathname==='/stocks'?renderStocks():renderIssue()).catch(e=>{main.innerHTML='<div class="empty"><h1>暂时无法打开这一页</h1><p>'+esc(e.message)+'</p><a href="'+sitePath('/archive')+'">查看往期日报</a></div>'});

