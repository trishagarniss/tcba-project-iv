import snapshot from '../../public/market-snapshot.json'
import { getForecast } from './format'

export {
  formatCompactVolume,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatPrice,
  getForecast,
  isSnapshotStale,
  sectorLabel,
  sectors,
  tickerSlug,
} from './format'

export const market = snapshot

export function buildPriceIndex(data = snapshot) {
  const byTicker = new Map()
  for (const row of data.prices || []) {
    if (!byTicker.has(row.ticker)) byTicker.set(row.ticker, [])
    byTicker.get(row.ticker).push(row)
  }
  return byTicker
}

export function getLatestMarketRows(data = snapshot) {
  const byTicker = buildPriceIndex(data)
  return (data.tickers || []).map((meta) => {
    const history = byTicker.get(meta.ticker) || []
    const latest = history.at(-1) || null
    const prev = history.length >= 2 ? history.at(-2) : null
    const latestClose = latest ? Number(latest.close ?? latest.adj_close) : null
    const prevClose = prev ? Number(prev.close ?? prev.adj_close) : null
    const dailyChange =
      latestClose !== null && prevClose && prevClose > 0
        ? (latestClose - prevClose) / prevClose
        : null
    return {
      ...meta,
      date: latest?.date || data.as_of,
      open: latest?.open ?? null,
      high: latest?.high ?? null,
      low: latest?.low ?? null,
      close: latestClose,
      adj_close: latest?.adj_close ?? latestClose,
      volume: latest?.volume ?? null,
      dailyChange,
    }
  })
}

export function buildCompositeIndexSeries(data = snapshot, sessions = 90) {
  const byDate = new Map()
  const byTicker = buildPriceIndex(data)
  const tickerList = data.tickers || []
  const baseByTicker = new Map()

  const allDates = Array.from(new Set((data.prices || []).map((p) => p.date))).sort()
  const slicedDates = allDates.slice(-Math.max(2, sessions))
  if (!slicedDates.length) return []

  const firstDate = slicedDates[0]
  for (const t of tickerList) {
    const series = byTicker.get(t.ticker) || []
    const firstPoint = series.find((p) => p.date >= firstDate) || series[0]
    if (firstPoint && Number(firstPoint.adj_close) > 0) {
      baseByTicker.set(t.ticker, Number(firstPoint.adj_close))
    }
  }

  for (const row of data.prices || []) {
    if (row.date < firstDate) continue
    const base = baseByTicker.get(row.ticker)
    if (!base) continue
    const normalized = (Number(row.adj_close) / base) * 100
    if (!byDate.has(row.date)) byDate.set(row.date, { sum: 0, count: 0 })
    const bucket = byDate.get(row.date)
    bucket.sum += normalized
    bucket.count += 1
  }

  return slicedDates
    .map((date) => {
      const bucket = byDate.get(date)
      return bucket && bucket.count > 0
        ? { date, value: Number((bucket.sum / bucket.count).toFixed(2)) }
        : null
    })
    .filter(Boolean)
}

export function forecastRows(horizon = 5, model = 'baseline', sector = null, data = snapshot) {
  const byTicker = buildPriceIndex(data)
  const metaMap = new Map((data.tickers || []).map((item) => [item.ticker, item]))
  return (data.predictions || [])
    .filter((row) => Number(row.horizon_trading_days) === Number(horizon))
    .filter((row) => !sector || row.sector === sector)
    .map((row) => {
      const latest = (byTicker.get(row.ticker) || []).at(-1) || null
      const forecast = getForecast(row, model)
      const currentPrice = latest?.adj_close ?? latest?.close ?? null
      const impliedPrice =
        currentPrice !== null && forecast && Number.isFinite(forecast.value)
          ? Number(currentPrice) * (1 + forecast.value)
          : null
      return {
        ...row,
        company: metaMap.get(row.ticker)?.company || row.ticker,
        forecast,
        price: currentPrice,
        impliedPrice,
      }
    })
}
