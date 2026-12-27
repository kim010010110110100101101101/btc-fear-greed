'use strict';

// Static text is paired in index.html. These messages are used for data-dependent UI and exports.
const messages = {
  zh: {
    freq: {day:'日',week:'周',month:'月',quarter:'季'},
    windows: {day:'近 3 个月',week:'近 1 年',month:'近 3 年',quarter:'近 3 年'},
    moods: ['极度恐慌','恐慌','中性','贪婪','极度贪婪'],
    periodCount: n => n + ' 期',
    total: n => '共 ' + n + ' 期',
    label: (name,mean) => name + '线 · ' + (mean ? '日均值' : '期末值'),
    cardNames: (freq,partial,mean) => {
      const name = messages.zh.freq[freq];
      const prefix = partial ? '本' + name + '至今 · ' : '';
      return [prefix + (mean ? '指数均值' : partial ? '指数' : '恐慌与贪婪指数'),
        prefix + (mean ? 'BTC 均价' : 'BTC 收盘价'),freq === 'day' ? '较前日' : '较上' + name];
    },
    delta: n => n ? (n > 0 ? '+' : '') + n + ' 点' : '持平',
    index:'指数', price:'BTC 价格', days:'有效天数', ongoing:'进行中', complete:'已结束',
    showPoint:'在图表中定位', hint:'点击图表固定读数', pinned:'已固定 · ← → 逐期查看 · Esc 取消',
    loading:'正在读取市场数据…',
    stale: date => '数据截至 '+date+' UTC，最新收盘数据尚未更新。',
    snapshot:'离线文件仅包含生成时的记录。',
    error:'市场数据加载失败。请刷新页面，或使用项目根目录的单文件展示页。',
    csv:['起始日 UTC','截止日 UTC','周期','状态','CoinMarketCap 期末指数','期末情绪','BTC 收盘价 USD','CoinMarketCap 指数日均值','日均情绪','BTC 日均价 USD','有效天数','已过天数']
  },
  en: {
    freq: {day:'Daily',week:'Weekly',month:'Monthly',quarter:'Quarterly'},
    windows: {day:'3 months',week:'1 year',month:'3 years',quarter:'3 years'},
    moods:['Extreme Fear','Fear','Neutral','Greed','Extreme Greed'],
    periodCount: n => n + ' periods',
    total: n => n + ' periods',
    label: (name,mean) => name + ' · ' + (mean ? 'Daily avg' : 'Period end'),
    cardNames: (freq,partial,mean) => {
      const unit = {day:'day',week:'week',month:'month',quarter:'quarter'}[freq];
      const prefix = partial ? 'This ' + unit + ' · ' : '';
      return [prefix + (mean ? 'Avg index' : partial ? 'Index' : 'Fear & Greed Index'),
        prefix + (mean ? 'Avg BTC close' : 'BTC close'),'vs prior ' + unit];
    },
    delta: n => n ? (n > 0 ? '+' : '') + n + (Math.abs(n) === 1 ? ' pt' : ' pts') : 'Flat',
    index:'Index', price:'BTC price', days:'Days covered', ongoing:'In progress', complete:'Complete',
    showPoint:'Show on chart', hint:'Click to pin a reading', pinned:'Pinned · ← → to browse · Esc to unpin',
    loading:'Loading market data…',
    stale: date => 'Data through '+date+' UTC. The latest close is pending.',
    snapshot:' This offline copy only includes data available when it was built.',
    error:'Market data could not be loaded. Reload the page or open the standalone HTML file in the project folder.',
    csv:['Start date UTC','End date UTC','Frequency','Status','CoinMarketCap end score','End sentiment','BTC close USD','CoinMarketCap average score','Average sentiment','Average BTC close USD','Days covered','Days elapsed']
  }
};

function initialLanguage(search) {
  return new URLSearchParams(search).get('lang') === 'en' ? 'en' : 'zh';
}

function viewURL(href, lang, freq, mode) {
  const url = new URL(href);
  if (lang === 'en') url.searchParams.set('lang','en');
  else url.searchParams.delete('lang');
  if (freq !== 'day') url.searchParams.set('freq',freq);
  else url.searchParams.delete('freq');
  if (mode === 'mean') url.searchParams.set('mode',mode);
  else url.searchParams.delete('mode');
  return url.href;
}

const englishDate = new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
const englishDay = new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
const englishMonth = new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',year:'numeric'});

function formatDate(date,lang) {
  return lang === 'en' ? englishDate.format(Date.parse(date)) : date;
}

function axisDate(date,lang,freq,small) {
  const year = date.slice(0,4);
  if (freq === 'quarter') {
    const quarter = 'Q' + Math.ceil(+date.slice(5,7)/3);
    return lang === 'en' ? quarter+' '+year : year+' '+quarter;
  }
  if (freq === 'day') return lang === 'en' ? englishDay.format(Date.parse(date)) : date.slice(5);
  if (freq === 'month' || small) return lang === 'en' ? englishMonth.format(Date.parse(date)) : year+'-'+date.slice(5,7);
  return formatDate(date,lang);
}

function translatePage(lang) {
  const en = lang === 'en';
  document.documentElement.lang = en ? 'en' : 'zh-CN';
  for (const el of document.querySelectorAll('[data-en]')) {
    const field = el.tagName === 'META' ? 'content' : 'textContent';
    el.dataset.zh ??= el[field];
    el[field] = en ? el.dataset.en : el.dataset.zh;
  }
  for (const el of document.querySelectorAll('[data-en-label]')) {
    el.dataset.zhLabel ??= el.getAttribute('aria-label');
    const label = en ? el.dataset.enLabel : el.dataset.zhLabel;
    el.setAttribute('aria-label',label);
    if (el.hasAttribute('title')) el.title = label;
  }
  const button = document.querySelector('#language');
  button.lang = en ? 'zh-CN' : 'en';
  const guide = document.querySelector('#guide');
  guide.href = guide.href.replace(/README(?:\.en)?\.md$/, en ? 'README.en.md' : 'README.md');
}
