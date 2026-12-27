import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addMonths, bounds, dataset, dateOf, firstRequired, shift, summarize, validate } from '../scripts/market.mjs';
import { getCandles, getScores } from '../scripts/source.mjs';

test('calendar subtraction clamps to month ends, including leap days', () => {
  assert.equal(addMonths('2024-05-31',-3), '2024-02-29');
  assert.equal(addMonths('2024-02-29',-12), '2023-02-28');
  assert.equal(addMonths('2024-02-29',-36), '2021-02-28');
  assert.equal(addMonths('2025-01-31',-3), '2024-10-31');
});

test('weeks start Monday and cross year boundaries, quarters use calendar boundaries', () => {
  assert.deepEqual(bounds('2025-01-01','week'),['2024-12-30','2025-01-05']);
  assert.deepEqual(bounds('2024-02-29','month'),['2024-02-01','2024-02-29']);
  assert.deepEqual(bounds('2024-01-01','quarter'),['2024-01-01','2024-03-31']);
  assert.deepEqual(bounds('2024-12-31','quarter'),['2024-10-01','2024-12-31']);
});

test('end values and means use the same dates, including a partial period', () => {
  const rows = [
    {date:'2024-01-01',index:0,price:10.01},
    {date:'2024-01-02',index:100,price:12.02},
    {date:'2024-01-03',index:22,price:20.01}
  ];
  assert.deepEqual(summarize(rows,'quarter','2024-01-03').periods,[
    {start:'2024-01-01',end:'2024-01-03',partial:true,count:3,days:3,index:22,price:20.01,meanIndex:40.67,meanPrice:14.01}
  ]);
  assert.equal(summarize(rows.slice(0,2),'week','2024-01-02').periods[0].meanPrice,11.02);
});

function fixture(end) {
  const scores = new Map(), prices = new Map();
  for (let d = firstRequired(end); d <= end; d = shift(d,1)) {
    scores.set(d,40);
    prices.set(d,50000);
  }
  return { scores, prices };
}

test('filter by end date inclusively, preserve full first period for averaging', () => {
  const end = '2025-03-31';
  const {scores,prices} = fixture(end);
  const d = dataset(end, scores, prices);
  validate(d);
  assert.equal(d.series.day.periods[0].start,'2024-12-31');
  assert.equal(d.series.week.periods[0].end,'2024-03-31');
  assert.equal(d.series.month.periods[0].start,'2022-03-01');
  assert.equal(d.series.quarter.periods[0].start,'2022-01-01');
  assert.equal(d.series.quarter.periods[0].days,90);
  assert.equal(d.series.quarter.periods.length,13);
  assert.equal(d.series.month.periods.length,37);
  assert.equal(d.series.week.periods.at(-1).count,1);
  assert.equal(d.series.week.periods.at(-1).partial,true);
  assert.equal(d.series.month.periods.at(-1).partial,false);
  assert.equal(d.series.quarter.periods.at(-1).partial,false);
  d.series.day.periods.shift();
  assert.throws(() => validate(d), /coverage/);
});

test('complete CMC history includes October 26 in monthly and quarterly averages', () => {
  const end = '2026-02-28';
  const {scores,prices} = fixture(end);
  scores.set('2024-10-26',50);
  prices.set('2024-10-26',100000);
  const d = dataset(end,scores,prices);
  validate(d);
  assert.equal(d.indexSource,'CoinMarketCap');
  assert.equal(d.priceSource,'Coinbase Exchange');
  assert.deepEqual(d.missingIndex,[]);
  for (const freq of ['month','quarter']) {
    const p = d.series[freq].periods.find(p => p.start === '2024-10-01');
    assert.equal(p.count, p.days);
    assert.equal(p.meanIndex,freq === 'month' ? 40.32 : 40.11);
    assert.equal(p.meanPrice,freq === 'month' ? 51612.90 : 50543.48);
  }
  scores.delete('2024-10-26');
  assert.throws(() => dataset(end,scores,prices), /2024-10-26/);
  assert.throws(() => validate({...d,indexSource:undefined}), /data sources/);
  assert.throws(() => validate({...d,missingIndex:['2024-10-26']}), /Incomplete/);
});

test('missing closes, unexpected gaps, and out-of-range values block publication', () => {
  const end = '2025-12-01';
  const {scores,prices} = fixture(end);
  scores.delete('2025-04-01');
  assert.throws(() => dataset(end,scores,prices), /2025-04-01/);
  scores.set('2025-04-01',101);
  assert.throws(() => dataset(end,scores,prices), /2025-04-01/);
  scores.set('2025-04-01',0);
  prices.delete(end);
  assert.throws(() => dataset(end,scores,prices), /BTC-USD/);
});

test('Coinbase paging handles reversed candles, extra dates, and current unclosed candle', async () => {
  const end = '2025-12-26';
  const prices = await getCandles(end, async url => {
    const q = new URL(url).searchParams;
    assert.equal(q.get('granularity'),'86400');
    const candles=[];
    for (let d = shift(q.get('start'),-1);d <= q.get('end');d = shift(d,1)) {
      candles.unshift([Date.parse(d)/1000,1,20,12,17.54,55]);
    }
    assert.ok(candles.length <= 300);
    return candles;
  });
  assert.deepEqual(prices.get(firstRequired(end)),[12,20,1,17.54]);
  assert.deepEqual(prices.get(end),[12,20,1,17.54]);
  assert.equal(prices.has(shift(end,1)),false);
  assert.equal(prices.size,(Date.parse(end)-Date.parse(firstRequired(end)))/86400000+1);
});

const chart = points => ({status:{error_code:'0'},data:{dataList:points}});

test('CoinMarketCap requests the full window, uses score and excludes its live point', async () => {
  const end = '2025-05-01';
  const start = Date.parse('2022-04-01')/1000, last = Date.parse(end)/1000;
  const scores = await getScores(end, async url => {
    const u = new URL(url);
    assert.equal(u.origin+u.pathname,'https://api.coinmarketcap.com/data-api/v3/fear-greed/chart');
    assert.equal(u.searchParams.get('start'),String(start));
    assert.equal(u.searchParams.get('end'),String(last+86400));
    return chart([
      {timestamp:String(start-86400),score:54},
      {timestamp:String(start),score:100},
      {timestamp:String(last),score:0,btcPrice:'12345.99'},
      {timestamp:String(last+86400+675),score:42}
    ]);
  });
  assert.deepEqual([...scores],[['2022-04-01',100],[end,0]]);
});

test('CoinMarketCap error responses, invalid scores and ambiguous days fail closed', async () => {
  const end = '2025-05-01';
  const row = {timestamp:String(Date.parse(end)/1000),score:35};
  await assert.rejects(getScores(end,async () => ({...chart([row]),status:{error_code:'400'}})),/CoinMarketCap response/);
  await assert.rejects(getScores(end,async () => chart([])),/CoinMarketCap response/);
  await assert.rejects(getScores(end,async () => chart([row,row])),/Duplicate/);
  await assert.rejects(getScores(end,async () => chart([{...row,timestamp:+row.timestamp+60}])),/midnight/);
  for (const score of [null,undefined,'',true,-1,101,12.3])
    await assert.rejects(getScores(end,async () => chart([{...row,score}])),/CoinMarketCap score/);
});

test('published chart periods stay capped and match the offline copy', () => {
  const d = JSON.parse(readFileSync('docs/data/index.json','utf8'));
  validate(d);
  assert.ok(d.asOf < dateOf(Date.now()));
  assert.deepEqual(Object.keys(d.series),['day','week','month','quarter']);
  const offline = readFileSync('BTC恐慌与贪婪指数_展示页.html','utf8');
  assert.ok(offline.includes(JSON.stringify(d)));
  assert.doesNotMatch(offline,/(?:src|href)="assets\//);
});
