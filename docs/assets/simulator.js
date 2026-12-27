'use strict';

function setupBacktest(snapshot) {
  const get = id => document.getElementById('bt' + id);
  const bars = snapshot.backtest;
  if (!bars?.length) {
    $('#backtest').hidden = true;
    $('nav a[href="#backtest"]').hidden = true;
    return;
  }
  const tr = (zh, en) => lang === 'en' ? en : zh;
  const percent = value => value == null ? '—' : (value > 0 ? '+' : '') + value.toFixed(2) + '%';
  const rate = result => result.n ? result.rate.toFixed(1) + '%' : '—';
  const label = side => side > 0 ? tr('做多','Long') : tr('做空','Short');
  const colored = value => '<b class="' + changeClass(value) + '">' + percent(value) + '</b>';
  const level = (n, below) => (below ? '&lt; ' : '≥ ') + n;
  const pageSize = 8;
  const last = bars.length - 1;
  const yearStart = bars.findIndex(row => row[0].slice(0,4) === snapshot.asOf.slice(0,4));
  const recent = bars.findIndex(row => row[0] >= snapshot.series.day.cutoff);
  const periods = {all:[0,last], recent:[recent,last], year:[yearStart,last], before:[0,yearStart-1]};
  let fixed = false, side = -1, view = 'threshold', page = 0;

  function settings(direction) {
    const [start,end] = periods[get('Window').value];
    const below = fixed ? direction > 0 : get('Trigger').value === 'below';
    const entry = fixed ? get(below ? 'Long' : 'Short') : get('Entry');
    const separate = direction < 0 && get('Split').checked;
    return {
      start, end, side:direction, below, entry:+entry.value, exit:+get('Exit').value,
      leverage:+get(separate ? 'ShortLev' : 'Lev').value,
      hold:fixed ? +get('Hold').value : 0, stop:fixed ? 0 : +get('Stop').value,
      fees:get('Fees').checked, cross:get('Cross').checked
    };
  }

  function summary(p, r) {
    const {side,leverage,stop,fees} = p;
    const liquidation = Math.abs(liquidationRatio(side,leverage,fees) - 1) * 100;
    const liqLabel = tr('估算强平','Est. liquidation') + (side > 0 ? ' ↓' : ' ↑') + liquidation.toFixed(2) + '%';
    const risk = !stop ? tr('未设止损','No stop') : stop >= liquidation ?
      '<b class="neg">' + tr('先触发强平','Liquidation before stop') + '</b>' :
      tr('止损净亏 ','Loss at stop ') + (leverage*(stop+(fees ? 0.1 : 0))).toFixed(2) + '%';
    const metric = (title, value) => '<div><span>' + title + '</span>' + colored(value) + '</div>';
    const open = r.open;
    const status = open ? tr('持仓始于 ','Open since ') + bars[open.from][0] + ' · ' +
      tr('浮盈亏 ','Open P&L ') + colored(open.net) : tr('期末无持仓','Flat at period end');
    const counts = tr(r.n+' 笔中 '+r.wins+' 胜',r.wins+' of '+r.n+' won');
    return '<article class="bt-result"><div class="row"><strong>' + label(side) + ' ' + leverage + '×</strong>' +
      '<span>' + tr('胜率','Win rate') + '</span><b class="bt-rate">' + rate(r) + '</b><span>' + counts + '</span></div>' +
      '<div class="bt-metrics">' + metric(tr('单笔均值','Avg. trade'),r.average) +
      metric(tr('已平仓复利','Closed return'),r.realized) + metric(tr('含浮盈亏复利','Total return'),r.total) + '</div>' +
      '<div class="bt-meta"><span>' + tr('止损 ','Stops ') + r.stops + ' · ' + tr('强平 ','Liquidations ') + r.liquidations +
      '</span><span>' + status + '</span></div><div class="bt-meta"><span>' + risk + '</span><span>' + liqLabel + '</span></div></article>';
  }

  function table(headers, body) {
    get('Table').innerHTML = '<table><thead><tr>' + headers.map(h => '<th scope="col">' + h + '</th>').join('') +
      '</tr></thead><tbody>' + body.join('') + '</tbody></table>';
  }

  function compare(p) {
    get('Table').classList.add('bt-comparison');
    const stops = view === 'stop';
    const key = stops ? 'stop' : fixed ? 'entry' : 'exit';
    const chosen = p[key];
    let steps;
    if (stops) steps = [0,1,3,5,8,10,15,20];
    else if (fixed) steps = p.below ? [10,15,20,25,30,35,40] : [60,65,70,75,80,85,90];
    else steps = [0,5,10,20,30,40,50,60,70].map(d => p.entry + (p.below ? d : -d)).filter(n => n >= 1 && n <= 100);
    const values = [...new Set([...steps,chosen])].sort((a,b) => !p.below && key === 'exit' ? b-a : a-b);
    if (fixed) values.unshift(null);
    const rows = values.map(n => ({n, r:backtest(bars,{...p, [key]:n})}));
    const max = Math.max(0.01,...rows.map(({r}) => Math.abs(r.average ?? 0)));
    const lines = rows.map(({n,r}) => {
      const reading = n == null ? tr('定期','Regular') : stops ? (n ? n+'%' : tr('关闭','Off')) :
        level(n,fixed ? p.below : !p.below);
      const value = n == null ? reading : '<button type="button" data-level="' + n + '">' + reading + '</button>';
      const width = (Math.abs(r.average ?? 0) * 50 / max).toFixed(2);
      const bar = '<div class="bt-bar ' + changeClass(r.average) + '" aria-hidden="true"><i style="width:' + width + '%"></i></div>';
      const duration = r.n ? r.days.toFixed(1) : '—';
      const wins = r.wins + ' / ' + r.n;
      return '<tr' + (n === chosen ? ' class="selected"' : '') + '><td>' + value +
        '<span class="bt-compact">' + (r.n ? duration+tr(' 天',' d') : '—') + '</span></td><td>' + rate(r) +
        '<span class="bt-compact">' + wins + '</span></td><td>' + wins + '</td><td>' + r.stops + ' / ' +
        r.liquidations + '</td><td>' + duration + '</td><td><div class="bt-mean">' + bar + colored(r.average) + '</div></td></tr>';
    });
    const heading = stops ? tr('价格止损','Stop') : fixed ? tr('开仓指数','Entry') : tr('平仓指数','Exit');
    table([heading+'<span class="bt-compact">'+tr('平均持仓','Avg. days')+'</span>',
      tr('胜率','Win rate')+'<span class="bt-compact">'+tr('胜 / 已平','W / N')+'</span>',
      tr('胜 / 已平仓','Wins / closed'),tr('止损 / 强平','Stops / liq.'),
      tr('平均天数','Avg. days'),tr('单笔均值','Avg. trade')],lines);
  }

  function ledger(r) {
    get('Table').classList.remove('bt-comparison');
    const reasons = {time:tr('到期','Expiry'), stop:tr('止损','Stop'), liquidation:tr('强平','Liquidation'), open:tr('持仓中','Open')};
    const total = r.trades.length;
    page = Math.min(page,Math.max(0,Math.ceil(total/pageSize)-1));
    const lines = r.trades.slice().reverse().slice(page*pageSize,(page+1)*pageSize).map(trade => {
      const {from, day, price, fill, reason, net, days} = trade;
      const status = reason === 'index' ? tr('指数 ','Index ') + bars[day-1][1] : reasons[reason];
      return '<tr><td>' + bars[from][0] + '</td><td>' + bars[from-1][1] + '</td><td>$' + money(price) +
        '</td><td>' + bars[day][0] + '</td><td>$' + money(fill) + '</td><td>' + days + '</td><td>' + status +
        '</td><td>' + colored(net) + '</td></tr>';
    });
    if (!total) lines.push('<tr><td colspan="8">' + tr('所选区间无交易','No trades in this period') + '</td></tr>');
    table([tr('开仓日期','Entry date'),tr('指数','Index'),tr('开仓价','Entry'),tr('平仓 / 估值日','Exit / mark'),
      tr('平仓 / 估值价','Price'),tr('天数','Days'),tr('状态','Status'),tr('净收益','Return')],lines);
    get('Pager').hidden = total <= pageSize;
    get('Count').textContent = tr('共 '+total+' 笔',total+' trades');
    get('Page').textContent = (page+1)+' / '+Math.ceil(total/pageSize);
    get('Prev').disabled = page === 0;
    get('Next').disabled = (page+1)*pageSize >= total;
  }

  function draw() {
    const long = settings(1), short = settings(-1);
    const p = side > 0 ? long : short;
    const split = get('Split').checked;
    get('Dates').textContent = bars[p.start][0] + ' — ' + bars[p.end][0] + ' · UTC';
    get('IndexFields').hidden = fixed;
    get('FixedFields').hidden = !fixed;
    get('StopView').hidden = fixed;
    get('Compare').textContent = fixed ? tr('开仓线对比','Entries') : tr('平仓线对比','Exits');
    get('Second').hidden = !split;
    get('LevText').textContent = split ? tr('做多杠杆','Long leverage') : tr('多空杠杆','Leverage');
    const output = (key,value) => {
      get(key).setAttribute('aria-valuetext',value);
      get('Inputs').querySelector('output[for="bt'+key+'"]').value = value;
    };
    output('Entry',(p.below ? '< ' : '≥ ')+p.entry);
    output('Exit',(p.below ? '≥ ' : '< ')+p.exit);
    output('Stop',p.stop ? p.stop+'%' : tr('关闭','Off'));
    output('Long','< '+long.entry);
    output('Short','≥ '+short.entry);
    active('#btStrategy', fixed ? 'fixed' : 'index');
    active('#btSide', side > 0 ? 'long' : 'short');
    active('#btView', view);
    const a = backtest(bars,long), b = backtest(bars,short);
    get('Summary').innerHTML = summary(long,a) + summary(short,b);
    get('Pager').hidden = true;
    if (view === 'trades') ledger(side > 0 ? a : b);
    else compare(p);
  }

  function refresh() { page = 0; draw(); }
  function switchGroup(id, select) {
    get(id).onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      select(button.dataset.key);
      refresh();
    };
  }
  switchGroup('Strategy', key => { fixed = key === 'fixed'; view = 'threshold'; });
  switchGroup('Side', key => { side = key === 'long' ? 1 : -1; });
  switchGroup('View', key => { view = key; });
  get('Prev').onclick = () => { page--; draw(); };
  get('Next').onclick = () => { page++; draw(); };
  get('Table').onclick = event => {
    const button = event.target.closest('[data-level]');
    if (!button) return;
    const field = view === 'stop' ? 'Stop' : fixed ? (side > 0 ? 'Long' : 'Short') : 'Exit';
    get(field).value = button.dataset.level;
    refresh();
    get('Table').querySelector('[data-level="'+button.dataset.level+'"]')?.focus({preventScroll:true});
  };
  get('Inputs').onsubmit = event => event.preventDefault();
  get('Inputs').oninput = event => {
    const field = event.target;
    if (field === get('Split') && field.checked) {
      get('ShortLev').value = get('ShortLevValue').value = get('Lev').value;
    }
    for (const key of ['Lev','ShortLev']) {
      const slider = get(key), number = get(key+'Value');
      if (field === slider) number.value = slider.value;
      if (field === number) {
        if (!number.value || !number.validity.valid) return;
        slider.value = number.value;
      }
    }
    if (field === get('Trigger') || field === get('Entry')) {
      const entry = get('Entry'), exit = get('Exit');
      const below = get('Trigger').value === 'below';
      const flip = field === get('Trigger');
      const target = flip ? 100 - exit.value : +exit.value;
      if (flip) entry.value = 100 - entry.value;
      exit.min = below ? entry.value : 1;
      exit.max = below ? 100 : entry.value;
      exit.value = target;
    }
    refresh();
  };
  for (const key of ['Lev','ShortLev']) {
    get(key+'Value').onblur = () => { get(key+'Value').value = get(key).value; };
  }
  return draw;
}
