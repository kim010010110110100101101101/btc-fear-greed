# CoinMarketCap Fear & Greed Index and BTC price

[简体中文](README.md) · **English**

[Open the English dashboard](https://kim010010110110100101101101.github.io/btc-fear-greed/?lang=en) · [Download the offline dashboard](https://github.com/kim010010110110100101101101/btc-fear-greed/raw/refs/heads/main/BTC恐慌与贪婪指数_展示页.html) · [View JSON](docs/data/index.json) · [Update history](https://github.com/kim010010110110100101101101/btc-fear-greed/actions/workflows/pages.yml)

Compare the [CoinMarketCap (CMC) Crypto Fear & Greed Index](https://coinmarketcap.com/charts/fear-and-greed-index/) with the [Coinbase Exchange BTC/USD](https://exchange.coinbase.com/trade/BTC-USD) closing price for the same UTC date. The index measures sentiment across the crypto market. It combines price momentum in major cryptocurrencies, BTC and ETH implied volatility, options put/call ratios, the stablecoin supply ratio and CMC platform activity.

![The English dashboard showing the daily CMC index and BTC closing price](docs/preview-en.png)

## Using the dashboard

The [main page](https://kim010010110110100101101101.github.io/btc-fear-greed/) and downloaded HTML file open in Simplified Chinese by default. Select **English** in the header to switch languages, or **中文** to switch back. The online page keeps the language, frequency and aggregation in its URL. Share the URL with `?lang=en` to open directly in English.

- **D, W, M, Q** select daily, weekly, monthly or quarterly data. For longer periods, switch between **End** and **Avg**.
- Select a legend item to hide or show a series. Choose a line or bar chart for the index.
- Click the chart or a date in **History** to pin a reading. Use the left and right arrow keys to move between periods. Press Esc to unpin it.
- Switching languages preserves the current view, pinned reading and history page.
- **Export CSV** includes every period in the selected window. Headers, frequency, status and sentiment labels follow the selected language. Both versions use UTC dates in `YYYY-MM-DD` format and identical numeric values.
- Open the downloaded HTML file directly in a browser. It contains the data, styles and both languages. Reopening the file starts in Chinese. Download a new copy to get a newer snapshot.

## [BTC strategy backtest](https://kim010010110110100101101101.github.io/btc-fear-greed/?lang=en#backtest)

Both dashboards support integer leverage from 1× to 100×. The default is 5×. Use the slider or enter a value. Select **Set long and short separately** to adjust each side independently. Each direction uses its own remaining equity for a single position at a time. Select **Long** or **Short** to inspect the comparison tables and individual trades.

- **Index exit** defaults to entering below 20 and exiting at 64 or above. You can also enter at a high score and exit at a lower one. A stop measures the adverse BTC price move from entry. Zero disables it. At 5× leverage, a stop filled at 5% costs 25.5% of margin including the default fees.
- **Fixed days** defaults to going long below 16 and short at 86 or above for seven days. Liquidations still apply with no price stop. Regular entries ignore the index.
- **Execution** uses the next UTC close after a signal. The default requires a fresh threshold crossing. Disable that option to allow reentry while the condition persists. Win rates and average trade returns include only closed positions. Total return includes the estimated net value of an open position at the last close.
- **Risk model** uses linear contracts, reserves 0.10% of entry notional for round-trip costs and estimates liquidation at 0.5% maintenance margin on current notional. The first stop or liquidation level hit during the day takes priority over a closing order. Gaps fill at the open. Coinbase spot candles approximate intraday prices. Exchange mark prices and margin rules can differ. Funding, liquidation fees and extra slippage are excluded.

## Data windows

The dashboard uses the same [rolling windows as etf-national-team](https://github.com/kim010010110110100101101101/etf-national-team/blob/main/docs/assets/history.js).

| Frequency | Window | Grouping |
| --- | --- | --- |
| Daily | 3 months | UTC calendar days, including weekends |
| Weekly | 1 year | Monday through Sunday |
| Monthly | 3 years | Calendar months |
| Quarterly | 3 years | Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec |

The cutoff is the latest completed UTC day minus the window length in calendar months. When the target month lacks that day, the cutoff falls on its last day. A period qualifies if its end date falls on or after the cutoff. The first period includes all days from its start.

For example, on December 26, 2026 the three-year cutoff is December 26, 2023. December 2023 and Q4 2023 both qualify, giving 37 monthly observations and 13 quarterly observations. A period marked **In progress** includes only completed UTC days.

## How to read the figures

- **End** uses the index and BTC close on the last completed day of the period. CMC and Coinbase publish at different times. Matching dates does not establish what price was available when a score was published.
- **Avg** takes the arithmetic mean of each series over the paired days in a period and rounds to two decimals.
- **Changes** compare the selected measure with the same measure in the previous period, in index points and price percentages. A dash indicates that the previous period falls outside the window. An open period is compared with the preceding completed period.
- **Sentiment mix** counts periods using the selected measure. The same CMC thresholds apply to individual scores and averages.

| Sentiment | Score |
| --- | --- |
| Extreme Fear | 0 to under 20 |
| Fear | 20 to under 40 |
| Neutral | 40 to under 60 |
| Greed | 60 to under 80 |
| Extreme Greed | 80 to 100 inclusive |

## Updates and storage

[GitHub Actions](.github/workflows/pages.yml) runs the update daily at 00:35 UTC and checks again at 04:35 UTC. The actual start time can vary. You can also run the workflow manually. A push to `main` builds and publishes the committed snapshot.

The update reads historical daily scores from [CMC’s public chart](https://coinmarketcap.com/charts/fear-and-greed-index/) and excludes the live point for the current day. The score may therefore differ from CMC’s live reading. Prices come from the close field of [Coinbase Exchange candles](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles) with 86,400-second granularity. No market data API keys are required. The public endpoints may change.

The build checks sources, UTC dates, score and price ranges, duplicates and coverage. If either series has a gap, a source fails or tests fail, the last successful deployment remains available. The page warns when data falls behind.

The JSON and offline HTML contain the four rolling windows and a `backtest` array. It starts on the first day of the quarter containing the three-year cutoff and ends on the last completed UTC date. Each row contains the UTC date, CMC score and BTC/USD open, high, low and close in that order. Git history retains older snapshots. The JSON fields `indexSource` and `priceSource` identify the providers. Each of `series.day`, `series.week`, `series.month` and `series.quarter` contains a `cutoff` and a `periods` array.

| Fields | Meaning |
| --- | --- |
| `start`, `end` | First and last included UTC dates |
| `partial` | Whether the period is still in progress |
| `count`, `days` | Paired days and elapsed days |
| `index`, `price` | End score and BTC closing price in USD |
| `meanIndex`, `meanPrice` | Mean daily score and mean BTC close in USD |

## Run locally

Use Node.js 22 or later. No third-party dependencies are required.

```sh
npm run refresh   # Fetch, validate and build the latest snapshot
npm run build     # Rebuild the standalone file from the committed JSON
npm test          # Run offline tests
npm run preview   # Serve the dashboard at http://127.0.0.1:4173/
```

Open [the local English view](http://127.0.0.1:4173/?lang=en) after starting the preview server.

Index data comes from CoinMarketCap and prices from Coinbase Exchange. The respective providers retain their data rights. Follow their terms and credit the sources when reusing the data. This dashboard is for research only and does not provide investment advice.
