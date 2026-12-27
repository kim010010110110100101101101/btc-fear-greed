// All calendar operations are UTC. Windows select periods by end date, inclusively.
export const months = { day: 3, week: 12, month: 36, quarter: 36 };
export const dateOf = ms => new Date(ms).toISOString().slice(0, 10);
export const shift = (date, n) => dateOf(Date.parse(date) + n * 86400000);
const days = (start, end) => (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
const round = x => Math.round(x * 100) / 100;

export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return dateOf(Date.UTC(y, m - 1 + n, Math.min(d, lastDay)));
}

export function bounds(date, freq) {
  if (freq === 'day') return [date, date];
  if (freq === 'week') {
    const start = shift(date, -((new Date(date).getUTCDay() + 6) % 7));
    return [start, shift(start, 6)];
  }
  const [y, m] = date.split('-').map(Number);
  const size = freq === 'month' ? 1 : 3;
  const start = dateOf(Date.UTC(y, Math.floor((m - 1) / size) * size, 1));
  return [start, shift(addMonths(start, size), -1)];
}

// Fetch the full first quarter, even if the 3-year boundary falls mid-quarter.
export const firstRequired = end => bounds(addMonths(end, -36), 'quarter')[0];

export function summarize(rows, freq, end) {
  const cutoff = addMonths(end, -months[freq]);
  const periods = [];
  let group;
  for (const row of rows) {
    if (!group || row.date > group.until) {
      const [start, until] = bounds(row.date, freq);
      group = { start, until, scores: 0, cents: 0, count: 0 };
    }
    group.scores += row.index;
    group.cents += Math.round(row.price * 100);
    group.count++;
    if (row.date !== group.until && row.date !== end) continue;
    if (row.date < cutoff) continue;
    periods.push({
      start: group.start, end: row.date, partial: row.date < group.until,
      count: group.count, days: days(group.start, row.date),
      index: row.index, price: row.price,
      meanIndex: round(group.scores / group.count),
      meanPrice: Math.round(group.cents / group.count) / 100
    });
  }
  return { cutoff, periods };
}

export function dataset(end, scores, prices) {
  const rows = [];
  for (let date = firstRequired(end); date <= end; date = shift(date, 1)) {
    const index = scores.get(date), price = prices.get(date);
    if (!Number.isFinite(price) || price <= 0) throw Error('Missing or invalid BTC-USD close: ' + date);
    if (!Number.isInteger(index) || index < 0 || index > 100) throw Error('Missing or invalid CoinMarketCap score: ' + date);
    rows.push({ date, index, price });
  }
  const series = Object.fromEntries(Object.keys(months).map(freq => [freq, summarize(rows, freq, end)]));
  return { asOf: end, timezone: 'UTC', currency: 'USD',
    indexSource: 'CoinMarketCap', priceSource: 'Coinbase Exchange', missingIndex: [], series };
}

// Keep one dated tuple per UTC day alongside the capped chart windows.
export function marketSnapshot(end, scores, bars) {
  const prices = new Map(), backtest = [];
  for (let date = firstRequired(end); date <= end; date = shift(date, 1)) {
    const bar = bars.get(date);
    if (!Array.isArray(bar) || bar.length !== 4 || !bar.every(n => Number.isFinite(n) && n > 0))
      throw Error('Missing or invalid BTC-USD candle: ' + date);
    const [open, high, low, close] = bar;
    if (low > Math.min(open, close) || high < Math.max(open, close))
      throw Error('Inconsistent BTC-USD candle: ' + date);
    prices.set(date, close);
    backtest.push([date, scores.get(date), ...bar]);
  }
  return { ...dataset(end, scores, prices), backtest };
}

export function validateSnapshot(data) {
  validate(data);
  const scores = new Map(), bars = new Map();
  let expected = firstRequired(data.asOf);
  for (const [date, score, ...bar] of data.backtest) {
    if (date !== expected) throw Error('Unexpected backtest date: ' + date);
    scores.set(date, score);
    bars.set(date, bar);
    expected = shift(date, 1);
  }
  if (expected !== shift(data.asOf, 1)) throw Error('Incomplete backtest window');
  const rebuilt = marketSnapshot(data.asOf, scores, bars);
  if (JSON.stringify(rebuilt.series) !== JSON.stringify(data.series))
    throw Error('Backtest and dashboard series disagree');
}

export function validate(data) {
  const { asOf, series, missingIndex } = data;
  if (data.indexSource !== 'CoinMarketCap' || data.priceSource !== 'Coinbase Exchange')
    throw Error('Unexpected data sources. Run npm run refresh to rebuild the series.');
  if (!Array.isArray(missingIndex) || missingIndex.length) throw Error('Incomplete CoinMarketCap series');
  if (dateOf(Date.parse(asOf)) !== asOf || asOf >= dateOf(Date.now())) throw Error('Expected a closed UTC date');
  for (const [freq, length] of Object.entries(months)) {
    const { cutoff, periods } = series[freq];
    if (cutoff !== addMonths(asOf, -length) || periods.at(-1)?.end !== asOf) throw Error('Bad window: ' + freq);
    let next = bounds(cutoff, freq)[0];
    for (const p of periods) {
      const [start, until] = bounds(next, freq);
      const end = until < asOf ? until : asOf;
      const n = days(start, end);
      if (p.start !== start || p.end !== end || p.partial !== (end < until) ||
          p.end < cutoff || p.days !== n || p.count !== n || p.count < 1)
        throw Error('Bad coverage: ' + freq + ' ' + p.end);
      if (!Number.isInteger(p.index) || ![p.index, p.meanIndex].every(x => Number.isFinite(x) && x >= 0 && x <= 100) ||
          ![p.price, p.meanPrice].every(x => Number.isFinite(x) && x > 0) ||
          (p.count === 1 && (p.price !== p.meanPrice || p.index !== p.meanIndex)))
        throw Error('Bad values: ' + freq + ' ' + p.end);
      next = shift(end, 1);
    }
    const last = periods.at(-1), day = series.day.periods.at(-1);
    if (last.price !== day.price || last.index !== day.index) throw Error('Unmatched closes: ' + freq);
  }
}
