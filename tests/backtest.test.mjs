import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { validateSnapshot, shift } from '../scripts/market.mjs';

const read = path => readFileSync(path, 'utf8');
const script = read('docs/assets/backtest.js');
const { backtest, liquidationRatio } = runInNewContext(script + '\n({backtest, liquidationRatio})');
const base = { side:1, leverage:5, entry:20, exit:64, below:true, hold:0, stop:5, fees:true, cross:true };
const closeTo = (actual, expected) => assert.ok(Math.abs(actual-expected) < 1e-8, actual + ' vs ' + expected);
const bar = (index, close=100, high=close, low=close, open=close) => [index,open,high,low,close];
const simulate = (tail, options={}) => {
  const rows = [bar(20),bar(19),bar(19,100,200,1),...tail];
  return backtest(rows.map((row,i) => [shift('2025-01-01',i),...row]),{...base,...options});
};

test('index orders wait for the following close and ignore pre-entry extremes', () => {
  const r = simulate([bar(64,102),bar(15,104)]);
  assert.equal(r.trades[0].from,2);
  assert.equal(r.trades[0].day,4);
  assert.equal(r.trades[0].reason,'index');
  assert.equal(r.wins,1);
  closeTo(r.realized,19.5);
  const high = backtest([bar(79),bar(80),bar(50),bar(49),bar(60,95)].map((b,i)=>[i,...b]),
    {...base,entry:80,exit:50,below:false,side:-1});
  assert.equal(high.trades[0].day,4);
  closeTo(high.average,24.5);
});

test('leverage scales P&L and round-trip costs on both sides', () => {
  for (const side of [-1,1]) for (const leverage of [1,3,5,10,100]) {
    const bars = [bar(20,100+side*0.25)];
    closeTo(simulate(bars,{side,leverage,hold:1}).average,0.15*leverage);
    closeTo(simulate(bars,{side,leverage,hold:1,fees:false}).average,0.25*leverage);
  }
  for (const leverage of [0,1.5,101,NaN]) assert.throws(()=>simulate([],{leverage}),/leverage/);
});

test('the nearest intraday barrier wins, including on a scheduled exit day', () => {
  for (const side of [-1,1]) {
    const bars = [bar(64),bar(20,100,130,70)];
    const stopped = simulate(bars,{side});
    assert.equal(stopped.stops,1);
    assert.equal(stopped.liquidations,0);
    closeTo(stopped.average,-25.5);
    const liq = simulate(bars,{side,leverage:30});
    assert.equal(liq.liquidations,1);
    assert.equal(liq.stops,0);
    const ratio = liq.trades[0].fill/100;
    closeTo((1+liq.average/100)/30,0.005*ratio);
    closeTo(ratio,liquidationRatio(side,30,true));
    assert.equal(simulate(bars,{side,stop:0}).liquidations,1);
    assert.equal(simulate(bars,{side,hold:2}).liquidations,1);
  }
});

test('gap fills use the open, losses are capped and exhausted equity cannot reopen', () => {
  closeTo(simulate([bar(50,100,101,90,92)]).average,-40.5);
  const r = simulate([bar(10,100,125,99,120),bar(10),bar(10)],{side:-1,cross:false});
  assert.equal(r.liquidations,1);
  assert.equal(r.trades.length,1);
  assert.equal(r.total,-100);
});

test('costed open marks stay out of wins and compound on remaining equity', () => {
  const bars = [bar(10,100,105,90),bar(10),bar(10,102)];
  const once = simulate(bars);
  assert.equal(once.open,undefined);
  const repeat = simulate(bars,{cross:false});
  assert.equal(repeat.n,1);
  assert.equal(repeat.wins,0);
  closeTo(repeat.open.net,9.5);
  closeTo(repeat.realized,-25.5);
  closeTo(repeat.total,100*(0.745*1.095-1));
  assert.equal(simulate([]).rate,null);
});

test('fixed positions can roll at expiry without an intraday price stop', () => {
  const r = simulate([bar(10,101,105,92),bar(10,102),bar(10,103)],{cross:false,hold:1});
  assert.equal(r.stops,0);
  assert.equal(r.n,3);
  assert.equal(r.trades[0].day,r.trades[1].from);
  assert.equal(r.trades[0].reason,'time');
});

test('full daily history agrees with the rolling windows and both scripts ship offline', () => {
  const snapshot = JSON.parse(read('docs/data/index.json'));
  validateSnapshot(snapshot);
  assert.equal(snapshot.backtest.at(-1)[0],snapshot.asOf);
  const offline = read('BTC恐慌与贪婪指数_展示页.html');
  assert.ok(offline.includes(script) && offline.includes(read('docs/assets/simulator.js')));
  const first = snapshot.backtest[0];
  first[3] = 0.01;
  assert.throws(()=>validateSnapshot(snapshot),/candle/);
  snapshot.backtest.shift();
  assert.throws(()=>validateSnapshot(snapshot),/backtest date/);
});
