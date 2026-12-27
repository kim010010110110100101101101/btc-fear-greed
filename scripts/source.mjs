import { dateOf, shift, firstRequired } from './market.mjs';
import { setTimeout as sleep } from 'node:timers/promises';

async function getJSON(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(25000), headers: {
        'User-Agent': 'btc-fear-greed/1.0', Accept: 'application/json'
      } });
      if (!res.ok) throw Error('HTTP ' + res.status + ' ' + url);
      return await res.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await sleep(1500 * 2 ** attempt);
    }
  }
}

function put(map, timestamp, value, start, end) {
  const ms = Number(timestamp) * 1000;
  if (!Number.isSafeInteger(ms)) throw Error('Bad timestamp');
  const date = dateOf(ms);
  if (date < start || date > end) return;
  if (ms % 86400000 !== 0) throw Error('Expected UTC midnight: ' + timestamp);
  if (map.has(date)) throw Error('Duplicate observation: ' + date);
  if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value))) throw Error('Bad value: ' + date);
  map.set(date, Number(value));
}

export async function getScores(end, read = getJSON) {
  const scores = new Map();
  const start = firstRequired(end);
  const stop = Date.parse(shift(end, 1)) / 1000;
  const query = new URLSearchParams({
    start: String(Date.parse(start) / 1000),
    end: String(stop)
  });
  const response = await read('https://api.coinmarketcap.com/data-api/v3/fear-greed/chart?' + query);
  const points = response?.data?.dataList;
  if (String(response?.status?.error_code) !== '0' || !Array.isArray(points) || !points.length)
    throw Error('Bad CoinMarketCap response: ' + (response?.status?.error_message || 'no daily scores'));
  // CMC appends a live point to the historical series. Only use completed UTC dates.
  // The chart's btcPrice is a separate quote, not the Coinbase daily close.
  for (const point of points) {
    if (Number(point.timestamp) >= stop) continue;
    if (!Number.isInteger(point.score) || point.score < 0 || point.score > 100)
      throw Error('Bad CoinMarketCap score at ' + point.timestamp);
    put(scores, point.timestamp, point.score, start, end);
  }
  return scores;
}

export async function getCandles(end, read = getJSON) {
  const bars = new Map();
  // The API accepts at most 300 candles and may return candles before the requested range.
  for (let start = firstRequired(end); start <= end; start = shift(start, 290)) {
    const next = shift(start, 290);
    const stop = next > end ? shift(end, 1) : next;
    const url = 'https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=86400&start=' + start + '&end=' + stop;
    const candles = await read(url);
    if (!Array.isArray(candles)) throw Error('Bad Coinbase Exchange response');
    for (const [timestamp, low, high, open, close] of candles) {
      const date = dateOf(timestamp * 1000);
      if (date < start || date >= stop) continue;
      if (!Number.isSafeInteger(timestamp) || timestamp % 86400 || bars.has(date))
        throw Error('Invalid or duplicate Coinbase timestamp: ' + timestamp);
      bars.set(date, [open, high, low, close]);
    }
  }
  return bars;
}
