const slotName = {am:'盘前机会',pm:'盘后总结'};
const CNINFO='https://www.cninfo.com.cn';
const INDUSTRY='https://sp.capco.org.cn:82/file/202609/gwfile/2026shangbangupiaodaima.pdf';
const cnDay=d=>new Date(d.getTime()+28800000).toISOString().slice(0,10);
function linksFor(r){const [code,,,org,market]=r;return {
 quote:'https://quote.eastmoney.com/'+market+'/'+code+'.html',
 compare:'https://emweb.securities.eastmoney.com/PC_HSF10/IndustryAnalysis/Index?type=web&code='+market.toUpperCase()+code,
 disclose:CNINFO+'/new/disclosure/stock?stockCode='+code+'&orgId='+encodeURIComponent(org),
 tv:market==='bj'?null:'https://www.tradingview.com/symbols/'+(market==='sh'?'SSE':'SZSE')+'-'+code+'/',industry:INDUSTRY}}

function searchStocks(rows,q){q=q.trim().toUpperCase();if(!q)return [];const score=r=>r[0]===q||r[1]===q?0:r[1].startsWith(q)||r[0].startsWith(q)?1:r[2].toUpperCase().startsWith(q)?2:3;
 return rows.filter(r=>r[0].includes(q)||r[1].toUpperCase().includes(q)||r[2].toUpperCase().includes(q)).sort((a,b)=>score(a)-score(b)||a[0].localeCompare(b[0])).slice(0,15).map(([code,name,,,market])=>({code,name,market}))}

function answerStock(s,q,previous){
 if(previous && /^(还有呢|然后呢|为什么|具体呢|展开|依据|来源|证据|详细说|怎么验证)[呢？?。]*$/.test(q))q=previous+" "+q;
 let text,refs=[];const source=(label,url)=>[label,url]; const news=s.notices.items, story=s.stories[0];
 const tokens=q.replace(/[？?。]/g,'').match(/分红|回购|减持|增持|业绩|订单|融资|停牌|复牌|风险|诉讼|收购|合同|利润|股东|调研/g)||[];
 const press=s.press||[];const pressMatches=press.filter(n=>tokens.some(t=>n.title.includes(t)));
 const matches=news.filter(n=>tokens.some(t=>n.title.includes(t)));
 if(tokens.length&&matches.length){text='最近披露中，与“'+tokens.join('、')+'”对应的公告有：\n'+matches.slice(0,3).map(n=>n.date+'　'+n.title).join('\n')+'。金额、是否已实施和适用期间请以原文为准。';refs=matches.slice(0,3).map(n=>source(n.title,n.url))}
 else if(pressMatches.length || (press.length && /为什|异动|今天|放量|大涨|下跌|盘中|消息/.test(q) && !/同行|板块/.test(q))){
 const picks=(pressMatches.length?pressMatches:press).slice(0,2);text=s.name+'近期有明确时间的公开报道：\n'+picks.map(a=>a.at+'　'+a.title).join('\n')+'。判断当日异动时，先对照行情发生的时间；盘后才披露的事项，只能作为后续跟踪线索。';refs=picks.map(a=>source(a.title,a.url));refs.push(source('核对行情时间',s.links.quote));
 }
 else if(/同行|同业|行业|板块|同类|相比/.test(q)){text=s.industry?'中上协 '+s.industryPeriod+' 分类里，'+s.name+'属于“'+s.industry+'”。比较今天的表现，可以在同行比较页查看同业，再在行情原页核对同一时刻的涨跌和成交。':'这只股票可从同行比较页查看同业，并在相同交易时点比较涨跌及成交。';refs=[source('同行比较',s.links.compare),source('行情原页',s.links.quote)];}
 else if(/最新|公告|披露|新闻/.test(q)&&!tokens.length){text=news.length?'查到的最近披露（日期为披露日）：\n'+news.slice(0,3).map(n=>n.date+'　'+n.title).join('\n'):'当前没有取到近期公告，点击巨潮原页可继续查询。';refs=news.slice(0,3).map(n=>source(n.title,n.url));refs.push(source('巨潮披露原页',s.links.disclose))}
 else if(/现价|多少钱|报价|盘口|实时|几块|最新价/.test(q)){text='盘中报价与行情时间戳可在'+s.name+'的行情原页查看。休市时看最近交易日收盘；盘中比较成交额需要选择上一交易日的同一时间。';refs=[source('打开个股行情',s.links.quote)];}
 else if(story&&(!tokens.length||tokens.some(t=>story.body.includes(t)))){text=story.date+' '+slotName[story.slot]+'跟踪过这只股票：\n'+story.body+'\n这是该期的观察。要判断今天是否延续，请用最新行情与最新披露核对。';refs=[source('阅读该期日报','/issue/'+story.date+'/'+story.slot),...story.refs.slice(0,2),source('行情原页',s.links.quote)];}
 else{text=(tokens.length?'最近取到的公告标题未匹配“'+tokens.join('、')+'”。':'当前材料不足以确认'+s.name+'这次波动的直接原因。')+(news[0]?' 最近的一份披露是 '+news[0].date+'《'+news[0].title+'》。披露日和股价变化接近，仍需要原文支持才能建立因果关系。':' 可以先查看发行人披露，再比较当天板块与个股走势。');refs=[...(news[0]?[source(news[0].title,news[0].url)]:[]),source('全部公告',s.links.disclose),source('行情原页',s.links.quote)]}
 return {text,refs};
}


(() => {
  const base = new URL('.', document.currentScript.src);
  const root = base.pathname;
  const pathname = '/' + location.pathname.slice(root.length).replace(/\/$/, '');
  const link = path => {
    const [route, query] = path.split('?');
    return root + route.replace(/^\/|\/$/g, '') + (route === '/' ? '' : '/') + (query ? '?' + query : '');
  };
  const cache = new Map();
  function load(file) {
    if (!cache.has(file)) cache.set(file, fetch(new URL(file, base)).then(response => {
      if (!response.ok) throw Error('这份资料暂时无法打开');
      return response.json();
    }).catch(error => { cache.delete(file); throw error; }));
    return cache.get(file);
  }
  async function issue(date, slot) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !['am','pm'].includes(slot)) throw Error('找不到这个版次');
    return load('issue/' + date + '/' + slot + '/data.json');
  }
  async function notices(code, saved) {
    try {
      const endpoint = new URL('https://np-anotice-stock.eastmoney.com/api/security/ann');
      endpoint.search = new URLSearchParams({stock_list:code, ann_type:'A', sr:'-1', page_size:'7', page_index:'1'});
      const response = await fetch(endpoint, {signal:AbortSignal.timeout(4500),credentials:'omit'});
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!Array.isArray(data.data?.list)) throw Error();
      const items = data.data.list.filter(a => /^AN\d+$/.test(a.art_code) && a.codes?.some(c => c.stock_code === code) && typeof a.title === 'string' && Date.parse(a.display_time?.slice(0,19).replace(' ','T')+'+08:00')<=Date.now())
        .map(a => ({title:a.title, date:a.display_time.slice(0,10), at:a.display_time.slice(0,16), url:'https://data.eastmoney.com/notices/detail/'+code+'/'+a.art_code+'.html'}));
      return {source:'东方财富公告索引', asof:new Date(Date.now()+28800000).toISOString().slice(0,10), live:true, items};
    } catch { return {items:[], asof:null, ...saved, live:false}; }
  }
  const cards = new Map();
  async function card(code) {
    if (cards.has(code)) return cards.get(code);
    const [catalog, profiles, index] = await Promise.all([load('catalog.json'),load('profiles.json'),load('editions.json')]);
    const row = catalog.find(r => r[0] === code);
    if (!row) throw Error('未找到证券，请核对名称或代码');
    const [disclosures, issues] = await Promise.all([notices(code, profiles[code]), Promise.all(index.items.slice(0,10).map(e=>issue(e.date,e.slot)))]);
    const stories = issues.flatMap(e => e.sections.filter(s => s.stocks.includes(code)).map(s => ({...s,date:e.date,slot:e.slot}))).slice(0,4);
    const result = {code,name:row[1],market:row[4],links:linksFor(row),industry:row[5],industryPeriod:'2026 年上半年',notices:disclosures,stories,press:profiles[code]?.press || []};
    cards.set(code,result);
    return result;
  }
  async function get(path, options) {
    const url = new URL(path, base);
    const p = url.searchParams;
    if (url.pathname === '/api/editions') return load('editions.json');
    if (url.pathname === '/api/issue') {
      const latest = p.has('date') ? {date:p.get('date'),slot:p.get('slot')} : (await load('editions.json')).items[0];
      return issue(latest.date,latest.slot);
    }
    if (url.pathname === '/api/search') return searchStocks(await load('catalog.json'),p.get('q') || '');
    if (url.pathname === '/api/stock') return card(p.get('code'));
    if (url.pathname === '/api/ask') {
      const {code,q,previous} = JSON.parse(options.body);
      return answerStock(await card(code),q,previous);
    }
    throw Error('未知请求');
  }
  window.dailyReader = {link,pathname,get};
})();
