'use strict';

// Linear contracts. Percentages use percentage points, prices use USD.
// Reserve round-trip costs on entry. Liquidate when remaining equity equals
// 0.5% of the position's current notional, independently for each side.
function liquidationRatio(side, leverage, fees) {
  return (side - 1 / leverage + (fees ? 0.001 : 0)) / (side - 0.005);
}

function backtest(bars, options) {
  const { side, leverage, entry, exit, below, hold, stop, fees, cross, start = 0, end = bars.length - 1 } = options;
  if (![1, -1].includes(side) || !Number.isInteger(leverage) || leverage < 1 || leverage > 100)
    throw Error('Invalid direction or leverage');
  const signal = score => entry == null || (below ? score < entry : score >= entry);
  const adverse = (value, threshold) => side * (value - threshold) <= 0;
  const liqRatio = liquidationRatio(side, leverage, fees);
  const trades = [];
  let position = null, equity = 1;

  function finish(day, price, reason) {
    const gross = side * (price / position.price - 1) * 100;
    const net = Math.max(-100, leverage * (gross - (fees ? 0.1 : 0)));
    trades.push({ ...position, day, fill: price, reason, net, days: day - position.from });
    if (reason !== 'open') equity *= 1 + net / 100;
    position = null;
  }

  // Orders from yesterday's score fill at today's close. Only positions
  // carried into this candle are exposed to today's high and low.
  for (let day = start + 1; day <= end && equity > 0; day++) {
    const [, , open, high, low, close] = bars[day];
    const previous = bars[day - 1][1];
    if (position) {
      const extreme = side > 0 ? low : high;
      const { liquidation, stopPrice, from } = position;
      if (adverse(open, liquidation)) {
        finish(day, open, 'liquidation');
        continue;
      }
      if (!hold && stop && !adverse(stopPrice, liquidation) && adverse(extreme, stopPrice)) {
        finish(day, adverse(open, stopPrice) ? open : stopPrice, 'stop');
        continue;
      }
      if (adverse(extreme, liquidation)) {
        finish(day, liquidation, 'liquidation');
        continue;
      }
      if (hold) {
        if (day - from < hold) continue;
        finish(day, close, 'time');
        // At expiry a new qualifying order can roll at the same close.
      } else {
        if (below ? previous >= exit : previous < exit) finish(day, close, 'index');
        continue;
      }
    }
    if (!signal(previous)) continue;
    if (cross && entry != null && (day < 2 || signal(bars[day - 2][1]))) continue;
    position = { from: day, price: close, liquidation: close * liqRatio, stopPrice: close * (100 - side * stop) / 100 };
  }
  if (position) finish(end, bars[end][5], 'open');
  const done = trades.filter(trade => trade.reason !== 'open');
  const open = trades.find(trade => trade.reason === 'open');
  const n = done.length;
  const wins = done.filter(trade => trade.net > 0).length;
  const mean = key => n ? done.reduce((sum, trade) => sum + trade[key], 0) / n : null;
  return {
    trades, open, n, wins, rate: n ? 100 * wins / n : null,
    stops: done.filter(trade => trade.reason === 'stop').length,
    liquidations: done.filter(trade => trade.reason === 'liquidation').length,
    average: mean('net'), days: mean('days'),
    realized: n ? 100 * (equity - 1) : null,
    total: trades.length ? 100 * (equity * (1 + (open?.net ?? 0) / 100) - 1) : null
  };
}
