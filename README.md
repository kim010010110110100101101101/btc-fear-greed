# CoinMarketCap 恐慌与贪婪指数与 BTC 价格

**简体中文** · [English](README.en.md)

[打开在线页面](https://kim010010110110100101101101.github.io/btc-fear-greed/) · [下载单文件离线版](https://github.com/kim010010110110100101101101/btc-fear-greed/raw/refs/heads/main/BTC恐慌与贪婪指数_展示页.html) · [查看 JSON](docs/data/index.json) · [更新记录](https://github.com/kim010010110110100101101101/btc-fear-greed/actions/workflows/pages.yml)

按 UTC 日期对齐 [CoinMarketCap（CMC）恐慌与贪婪指数](https://coinmarketcap.com/charts/fear-and-greed-index/) 和 [Coinbase Exchange BTC/USD](https://exchange.coinbase.com/trade/BTC-USD) 当日收盘价。CMC 指数衡量整个加密市场的情绪，综合主要币种的价格动量、BTC 和 ETH 隐含波动率、期权看跌看涨比率、稳定币供应比率及平台数据。全部历史统计统一使用 CMC 日值。在线页与离线版都支持切换周期、查看历史明细、导出 CSV。仅供数据研究，不构成投资建议。

![日线趋势页面示例](docs/preview.png)

## 统计与保留范围

沿用 [etf-national-team 的时间窗口](https://github.com/kim010010110110100101101101/etf-national-team/blob/main/docs/assets/history.js)。按最后一个已收盘的 UTC 日期减去相应自然月数，保留期末日大于或等于该边界的各期。目标月份没有同一日时取该月最后一天。

| 周期 | 滚动保留范围 | 分组方式 |
| --- | --- | --- |
| 日 | 近 3 个月 | UTC 自然日，周末也计入 |
| 周 | 近 1 年 | 周一至周日 |
| 月 | 近 3 年 | 自然月 |
| 季 | 近 3 年 | 1–3、4–6、7–9、10–12 月 |

窗口按期末筛选，首期从该期第一天计算。例如截止 2026-12-26，三年边界为 2023-12-26，2023 年 12 月和第四季度均在范围内。此时共有 37 个月值和 13 个季度值。当前周、月、季未结束时标记为「进行中」，只使用已收盘日。

- **期末值** 取同一周期最后一个已收盘日的指数和收盘价。日线不使用盘中报价。指数与收盘价公布时间不同，无法据此推断当时可交易的价格。
- **日均值** 取周期内配对日期的指数和收盘价各自的算术平均值，四舍五入到两位小数。未结束周期仅计入已收盘日。
- **变化** 指数显示与上期的点数差，价格显示相对上期的百分比。首期没有对照值，显示为横线。未结束周期与上一期同口径值比较。
- **情绪分档** 沿用 CMC 的五档区间，分别为极度恐慌 [0,20)、恐慌 [20,40)、中性 [40,60)、贪婪 [60,80)、极度贪婪 [80,100]。周期日均值也按相同边界划分。分布按所选口径的期数统计。
- **存储** 每次更新在内存中读取完整计算范围。只将四个滚动窗口的结果写入 `docs/data/index.json` 和离线 HTML，旧版本仍可在 Git 提交历史中查阅。CSV 导出当前周期的全部期数，包括期末值、日均值和有效天数。

## 使用

网页和离线版默认显示简体中文。点击右上角的 **English** 切换到英文，点击 **中文** 切回。切换时保留周期、统计方式、图表类型、固定读数和明细页码。在线版可直接分享[英文页面](https://kim010010110110100101101101.github.io/btc-fear-greed/?lang=en)，离线版重新打开时默认显示中文。

CSV 的列名、周期、状态和情绪标签跟随页面语言。日期统一使用 `YYYY-MM-DD`（UTC），两种语言下的数值完全相同。

点击图例显示或隐藏序列。点击图表或明细日期固定读数，用左右方向键逐期查看，按 Esc 退出。离线版下载后可直接双击打开，内容以生成时为准。页面预览图为静态示例。

## 自动更新

[GitHub Actions 工作流](.github/workflows/pages.yml) 每天北京时间 08:35 抓取，12:35 再检查一次，实际时间可能延迟。支持在 Actions 中手动运行。推送到 main 时用已提交的数据构建和发布。

- 从 [CoinMarketCap 公开图表](https://coinmarketcap.com/charts/fear-and-greed-index/)的历史序列读取每日 `score`，排除当天实时点。实时网页的最新读数可能与项目展示的最近已收盘日不同。BTC 价格独立取自 [Coinbase Exchange K 线接口](https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles) 的 86400 秒 K 线 close 字段。无需行情密钥。
- 检查数据来源、日期、取值范围、重复值和覆盖天数。任一天缺少 CMC 指数或 BTC 收盘价、接口不可用或测试失败时暂停发布，保留上次成功的页面。CMC 公开图表接口可能变更。数据落后时页面会提示。
- `docs/data/index.json` 的 `indexSource` 和 `priceSource` 标明指数和价格来源。在 `series.day`、`week`、`month`、`quarter` 下读取 `periods`。每期有起止日期 `start/end`、是否进行中 `partial`、有效与已过天数 `count/days`、期末值 `index/price` 和日均值 `meanIndex/meanPrice`。价格单位为美元。

## 本地运行

使用 Node.js 22 或以上版本，无需安装第三方依赖。

```sh
npm run refresh   # 抓取、校验、构建在线和离线数据
npm run build     # 从仓库内的 JSON 重新生成离线版
npm test          # 运行离线测试
npm run preview   # 打开 http://127.0.0.1:4173/
```

指数由 CoinMarketCap 提供，价格来自 Coinbase Exchange。数据权利归各自来源，使用时请遵守其条款并标注来源。
