'use strict';
const $ = selector => document.querySelector(selector);
const text = (selector, value) => { $(selector).textContent = value; };
const html = (selector, value) => { $(selector).innerHTML = value; };
const money = value => value.toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 });
const decimal = value => Number(value.toFixed(2));
const signed = value => (value > 0 ? '+' : '') + value;
const changeClass = n => n > 0 ? 'pos' : n < 0 ? 'neg' : '';
let lang = initialLanguage(location.search);
let t = messages[lang];
const moods = [
  [0,  '#ee605b', '#c94037', '#ffedeb'],
  [20, '#fb9c4f', '#b85a12', '#fff1e5'],
  [40, '#f4c84e', '#956c00', '#fff7db'],
  [60, '#79c6a6', '#168063', '#e7f8f1'],
  [80, '#11aa87', '#08785d', '#def8ef']
];
const mood = value => moods.findLast(([start]) => value >= start);
const moodName = m => t.moods[moods.indexOf(m)];
const tagStyle = m => '--color:' + m[2] + ';--tint:' + m[3];
const pageSize = 10;
const params = new URLSearchParams(location.search);
let freq = Object.hasOwn(t.freq, params.get('freq')) ? params.get('freq') : 'day';
let mode = params.get('mode') === 'mean' ? 'mean' : 'last';
let type = 'line', showIndex = true, showPrice = true;
let data, rows, page = 0, pinned = null, graph;
let renderBacktest;
const means = () => freq !== 'day' && mode === 'mean';
const dates = p => (p.start === p.end ? '' : formatDate(p.start,lang) + ' – ') + formatDate(p.end,lang);
const saveView = () => {
  if (location.protocol !== 'file:') history.replaceState(null,'',viewURL(location.href,lang,freq,mode));
};

function active(id, key) {
  for (const b of $(id).children) b.setAttribute('aria-pressed', String(b.dataset.key === key));
}

function gauge(score) {
  const point = (v, radius) => [73 - radius * Math.cos(Math.PI*v/100), 74 - radius * Math.sin(Math.PI*v/100)];
  let svg = '';
  moods.forEach(([start,color]) => {
    svg += '<path d="M' + point(start+.8,61) + ' A61 61 0 0 1 ' + point(start+19.2,61) +
      '" stroke="' + color + '" stroke-width="13" fill="none" stroke-linecap="round" pathLength="100" stroke-dasharray="76 24" stroke-dashoffset="-12"/>';
  });
  return svg + '<path d="M68 74L73 17L78 74Z" transform="rotate(' + ((score-50)*1.8) + ' 73 74)" fill="#21344f"/>' +
    '<circle cx="73" cy="74" r="7" fill="#21344f"/><circle cx="73" cy="74" r="2.5" fill="white"/>' +
    '<g fill="#738299" font-size="11"><text x="6" y="89">0</text><text x="140" y="89" text-anchor="end">100</text></g>';
}

function sparkline() {
  const values = rows.slice(-30).map(p => p.usd);
  const min = Math.min(...values), range = Math.max(...values) - min || 1;
  const points = values.map((v,i) => [3+142*i/(values.length-1), 67-54*(v-min)/range]);
  const line = points.join(' ');
  return '<defs><linearGradient id="orange" x2="0" y2="1"><stop stop-color="#ffad3a" stop-opacity=".32"/>' +
    '<stop offset="1" stop-color="#ffad3a" stop-opacity="0"/></linearGradient></defs>' +
    '<polygon points="3,80 ' + line + ' 145,80" fill="url(#orange)"/>' +
    '<polyline points="' + line + '" fill="none" stroke="var(--orange)" stroke-linejoin="round" stroke-width="2.3"/>' +
    '<circle cx="145" cy="' + points.at(-1)[1] + '" r="3.5" fill="var(--orange)"/>';
}

function cards() {
  const p = rows.at(-1), m = mood(p.score);
  const [indexName,priceName,vs] = t.cardNames(freq,p.partial,means());
  text('#indexName', indexName);
  text('#index', p.score);
  text('#mood', moodName(m));
  $('#mood').style.cssText = tagStyle(m);
  html('#gauge', gauge(p.score));
  html('#indexChange', vs + '<b class="' + changeClass(p.delta) + '">' + t.delta(p.delta) + '</b>');
  html('#priceName', priceName + (p.partial ? '' : ' <small>USD</small>'));
  text('#price', '$' + money(p.usd));
  html('#priceChange', vs + '<b class="' + changeClass(p.pct) + '">' + signed(p.pct) + '%</b>');
  html('#spark', sparkline());
  const counts = moods.map(m => rows.filter(r => mood(r.score) === m).length);
  text('#sample', t.windows[freq] + ' · ' + t.periodCount(rows.length));
  html('#bar', counts.map((n,i) => n ? '<i style="flex:'+ n +';background:'+moods[i][1]+'"></i>' : '').join(''));
  html('#keys', moods.map((m,i) => '<div style="--swatch:'+ m[1] +'"><i></i>'+ moodName(m) +'<b>'+ counts[i] +'</b></div>').join(''));
}

function chart() {
  const width = $('.plot').clientWidth, height = $('.plot').clientHeight;
  const small = width < 570;
  const left = showIndex ? (small ? 26 : 37) : 12;
  const right = width - (showPrice ? (small ? 43 : 70) : 13);
  const bottom = height - 32, top = 17;
  const values = rows.map(p => p.usd);
  const min = Math.min(...values), max = Math.max(...values);
  const unit = Math.max((max-min)/4, max*.006);
  const power = 10 ** Math.floor(Math.log10(unit));
  const step = [1,1.25,1.5,2,2.5,3,4,5,6,7.5,8,10].find(x => x*power >= unit) * power;
  const low = Math.max(0, Math.floor(((min+max)/2 - 2.5*step)/step + .5) * step);
  const space = (right-left)/rows.length;
  const pad = type === 'bars' && showIndex ? space/2 : 0;
  const x = i => left + pad + (right-left-2*pad)*i/(rows.length-1);
  const y = score => bottom - (bottom-top)*score/100;
  const yPrice = price => y((price-low)*20/step);
  graph = {x, y, yPrice, left, right, top, bottom, width};
  let svg = '<defs><linearGradient id="blue" x2="0" y2="1"><stop stop-color="#2e77f2" stop-opacity=".16"/>' +
    '<stop offset="1" stop-color="#2e77f2" stop-opacity=".015"/></linearGradient></defs>';
  const tick = (x,y,anchor,s) => '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="currentColor">'+s+'</text>';
  for (let i=0; i<=5; i++) {
    const height = y(i*20), usd = low + i*step;
    svg += '<path d="M'+left+' '+height+'H'+right+'" stroke="#e2e9f1" '+(i ? 'stroke-dasharray="4 4"' : '')+'/>';
    if (showIndex) svg += tick(left-10, height+4, 'end', i*20);
    if (showPrice) svg += tick(right+9, height+4, 'start', small ? decimal(usd/1000)+'k' : usd.toLocaleString('en-US'));
  }
  const labels = Math.min(rows.length, Math.max(3,Math.floor((right-left)/(small ? 74 : 107))+1));
  for (let i=0; i<labels; i++) {
    const j = Math.round((rows.length-1)*i/(labels-1)), date = rows[j].end;
    const s = axisDate(date,lang,freq,small);
    svg += tick(Math.max(23, Math.min(width-22, x(j))), bottom+23, 'middle', s);
  }
  function line(key, toY, color) {
    const points = rows.map((p,i) => x(i)+','+toY(p[key])).join(' ');
    if (key === 'score') svg += '<polygon points="'+left+','+bottom+' '+points+' '+right+','+bottom+'" fill="url(#blue)"/>';
    svg += '<polyline points="'+points+'" fill="none" stroke="'+color+'" stroke-width="'+ (small ? 1.9 : 2.5) +'" stroke-linecap="round" stroke-linejoin="round"/>';
    rows.forEach((p,i) => {
      if (space < 24 && i !== rows.length-1) return;
      svg += dot(x(i),toY(p[key]),color,i === rows.length-1 ? 4.5 : 3.2);
    });
  }
  if (showIndex && type === 'bars') {
    rows.forEach((p,i) => {
      const w = Math.min(38,space*.69);
      svg += '<rect x="'+(x(i)-w/2)+'" y="'+y(p.score)+'" width="'+w+'" height="'+(bottom-y(p.score))+'" rx="1.6" fill="#4b8af0" opacity=".75"/>';
    });
  } else if (showIndex) line('score',y,'var(--blue)');
  if (showPrice) line('usd',yPrice,'var(--orange)');
  html('#chart', svg + '<g id="cursor"></g>');
  for (const [id, show] of [['#showIndex',showIndex],['#showPrice',showPrice]]) $(id).setAttribute('aria-pressed', String(show));
  active('#type', type);
  inspect(pinned);
}

function dot(x,y,color,r) {
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" stroke="white" stroke-width="1.6" fill="'+ color +'"/>';
}

function inspect(i) {
  const tip = $('#tooltip');
  tip.hidden = i == null;
  if (tip.hidden) return html('#cursor','');
  const p = rows[i], {x,y,yPrice,top,bottom,width} = graph;
  const pos = x(i);
  html('#cursor', '<path d="M'+pos+' '+top+'V'+bottom+'" stroke="#899db8" stroke-dasharray="4 4"/>' +
    (showIndex ? dot(pos,y(p.score),'var(--blue)',5) : '') + (showPrice ? dot(pos,yPrice(p.usd),'var(--orange)',5) : ''));
  tip.innerHTML = '<span>'+ dates(p) +(p.partial ? ' · '+t.ongoing : '')+'</span>' +
    '<div>'+t.index+' · '+moodName(mood(p.score))+'<b>'+p.score+'</b></div><div>'+t.price+'<b>$'+money(p.usd)+'</b></div>' +
    (p.days > 1 ? '<div>'+t.days+'<b>'+p.count+' / '+p.days+'</b></div>' : '');
  tip.style.top = (top+4)+'px';
  tip.style.left = Math.max(0, Math.min(width-tip.offsetWidth, pos+tip.offsetWidth+15 > width ? pos-tip.offsetWidth-15 : pos+15))+'px';
}

function table() {
  const total = Math.ceil(rows.length / pageSize);
  const offset = page*pageSize;
  html('#rows', rows.slice().reverse().slice(offset,offset+pageSize).map((p,j) => {
    const i = rows.length-1-offset-j, m = mood(p.score);
    return '<tr class="'+(i===pinned?'selected':'')+'"><td><button data-index="'+i+'" title="'+t.showPoint+'">'+ dates(p)+'</button>'+
      (p.partial?' <small>'+t.ongoing+'</small>':'')+'</td><td><span class="tag" style="'+tagStyle(m)+'">'+moodName(m)+'</span></td>'+
      '<td>'+p.score+'</td><td class="'+changeClass(p.delta)+'">'+(i?signed(p.delta):'—')+'</td>'+
      '<td>$'+money(p.usd)+'</td><td class="'+changeClass(p.pct)+'">'+(i?signed(p.pct)+'%':'—')+'</td>'+
      '<td class="'+(p.days!==p.count?'incomplete':'')+'">'+p.count+' / '+p.days+'</td></tr>';
  }).join(''));
  text('#count',t.total(rows.length));
  text('#page', (page+1)+' / '+total);
  $('#prev').disabled = !page;
  $('#next').disabled = page+1 === total;
}

function download() {
  const lines = [t.csv];
  for (const p of rows) lines.push([p.start,p.end,t.freq[freq],p.partial?t.ongoing:t.complete,p.index,moodName(mood(p.index)),p.price,
    p.meanIndex,moodName(mood(p.meanIndex)),p.meanPrice,p.count,p.days]);
  const csv = '\uFEFF'+lines.map(row => row.join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv],{ type:'text/csv;charset=utf-8' }));
  a.download = 'BTC-CMC-'+freq+'-'+data.asOf+(lang === 'en' ? '-en' : '')+'.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

function render() {
  $('#mode').hidden = freq === 'day';
  active('#freq',freq);
  active('#mode',mode);
  rows = data.series[freq].periods.map(p => ({
    ...p, score:means()?p.meanIndex:p.index, usd:means()?p.meanPrice:p.price
  }));
  rows.forEach((p,i) => {
    if (!i) return;
    p.delta = decimal(p.score - rows[i-1].score);
    p.pct = decimal((p.usd/rows[i-1].usd-1)*100);
  });
  text('#window', t.windows[freq]);
  text('#dates', formatDate(rows[0].end,lang) + ' — ' + formatDate(data.asOf,lang));
  text('#detailTitle',t.label(t.freq[freq],means()));
  text('#hint',pinned == null ? t.hint : t.pinned);
  cards();
  chart();
  table();
}

function pin(i) {
  pinned = i;
  if (i != null) page = Math.floor((rows.length-1-i)/pageSize);
  inspect(pinned);
  table();
  text('#hint', pinned == null ? t.hint : t.pinned);
}

function bind() {
  const plot = $('.plot');
  for (const group of ['freq','mode','type']) {
    $('#'+group).onclick = e => {
      const key = e.target.closest('button')?.dataset.key;
      if (!key) return;
      if (group === 'type') { type = key; showIndex = true; chart(); return; }
      if (group === 'freq') freq = key;
      else mode = key;
      pinned = null;
      page = 0;
      saveView();
      render();
    };
  }
  $('#showIndex').onclick = () => { showIndex = !showIndex; if (!showIndex) showPrice = true; chart(); };
  $('#showPrice').onclick = () => { showPrice = !showPrice; if (!showPrice) showIndex = true; chart(); };
  const nearest = event => {
    const px = event.clientX - plot.getBoundingClientRect().left;
    return Math.max(0,Math.min(rows.length-1,Math.round((px-graph.x(0))/(graph.x(1)-graph.x(0)))));
  };
  plot.onpointermove = e => { if (pinned == null && e.pointerType !== 'touch') inspect(nearest(e)); };
  plot.onpointerleave = () => inspect(pinned);
  plot.onclick = e => { const i = nearest(e); pin(pinned === i ? null : i); };
  plot.onkeydown = e => {
    if (e.key === 'Escape') pin(null);
    if (['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      pin(Math.max(0,Math.min(rows.length-1,(pinned ?? rows.length-1)+(e.key==='ArrowLeft'?-1:1))));
    }
  };
  $('#rows').onclick = e => {
    if (!e.target.matches('button')) return;
    pin(+e.target.dataset.index);
    plot.focus({preventScroll:true});
    $('.chartPanel').scrollIntoView({block:'center'});
  };
  $('#download').onclick = download;
  $('#prev').onclick = () => { page--; table(); };
  $('#next').onclick = () => { page++; table(); };
  new ResizeObserver(chart).observe(plot);
  const links = [...document.querySelectorAll('nav a')];
  const scroll = () => {
    const atEnd = window.scrollY+window.innerHeight >= document.documentElement.scrollHeight-3;
    const current = atEnd ? links.at(-1) : links.filter(a => $(a.hash).getBoundingClientRect().top <= 125).at(-1);
    links.forEach(a => a.classList.toggle('current',a === current));
  };
  window.addEventListener('scroll',scroll,{passive:true});
  if (links.some(a => a.hash === location.hash)) $(location.hash).scrollIntoView();
  scroll();
}

function showLanguage() {
  translatePage(lang);
  if (!data) {
    text('#notice',data === null ? t.error : t.loading);
    return;
  }
  const date = formatDate(data.asOf,lang);
  text('#asOf',date);
  $('#asOf').dateTime = data.asOf;
  const stale = Date.now()-Date.parse(data.asOf) > 51*3600000;
  $('.updated').classList.toggle('stale',stale);
  $('#notice').hidden = !stale;
  text('#notice',stale ? t.stale(date) + ($('#embedded') ? t.snapshot : '') : '');
  render();
  renderBacktest?.();
}

async function init() {
  $('#language').onclick = () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    t = messages[lang];
    saveView();
    showLanguage();
  };
  showLanguage();
  const embedded = $('#embedded');
  data = embedded ? JSON.parse(embedded.textContent) : await (await fetch('data/index.json',{cache:'no-cache'})).json();
  if (data.indexSource !== 'CoinMarketCap') throw Error('Expected CoinMarketCap index data');
  renderBacktest = setupBacktest(data);
  showLanguage();
  bind();
}
init().catch(error => {
  data = null;
  $('#notice').hidden = false;
  $('.updated').classList.add('stale');
  text('#notice',t.error);
  console.error(error);
});
