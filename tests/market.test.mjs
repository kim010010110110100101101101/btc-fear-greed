import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addMonths, bounds, dataset, dateOf, firstRequired, shift, summarize, validate } from '../scripts/market.mjs';
import { getPrices, getScores } from '../scripts/source.mjs';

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

test('known missing score excludes the same price from both monthly and quarterly means', () => {
  const end = '2026-02-28';
  const {scores,prices} = fixture(end);
  scores.delete('2024-10-26');
  prices.set('2024-10-26',100000);
  const d = dataset(end,scores,prices);
  validate(d);
  for (const freq of ['month','quarter']) {
    const p = d.series[freq].periods.find(p => p.start === '2024-10-01');
    assert.equal(p.count, p.days-1);
    assert.equal(p.meanIndex,40);
    assert.equal(p.meanPrice,50000);
  }
  const short = d.series.day.periods[0];
  assert.equal(short.start,'2025-11-28');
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
  const prices = await getPrices(end, async url => {
    const q = new URL(url).searchParams;
    assert.equal(q.get('granularity'),'86400');
    const candles=[];
    for (let d = shift(q.get('start'),-1);d <= q.get('end');d = shift(d,1)) {
      candles.unshift([Date.parse(d)/1000,1,20,12,17.54,55]);
    }
    assert.ok(candles.length <= 300);
    return candles;
  });
  assert.equal(prices.get(firstRequired(end)),17.54);
  assert.equal(prices.get(end),17.54);
  assert.equal(prices.has(shift(end,1)),false);
  assert.equal(prices.size,(Date.parse(end)-Date.parse(firstRequired(end)))/86400000+1);
});

test('Alternative.me uses UTC seconds and rejects duplicate or empty observations', async () => {
  const end = '2025-05-01';
  const row = {timestamp:String(Date.parse(end)/1000),value:'0'};
  const scores = await getScores(end, async () => ({data:[row,{...row,timestamp:+row.timestamp+86400}]}));
  assert.deepEqual([...scores],[[end,0]]);
  await assert.rejects(getScores(end,async () => ({data:[row,row]})),/Duplicate/);
  await assert.rejects(getScores(end,async () => ({data:[{...row,value:''}]})),/Bad value/);
});

test('published JSON contains only capped periods and matches the offline copy', () => {
  const d = JSON.parse(readFileSync('docs/data/index.json','utf8'));
  validate(d);
  assert.ok(d.asOf < dateOf(Date.now()));
  assert.deepEqual(Object.keys(d.series),['day','week','month','quarter']);
  const offline = readFileSync('BTC恐慌与贪婪指数_展示页.html','utf8');
  assert.ok(offline.includes(JSON.stringify(d)));
  assert.doesNotMatch(offline,/(?:src|href)="assets\//);
});
