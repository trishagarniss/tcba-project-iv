'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  ChevronDown,
  Info,
  Layers3,
  TrendingUp,
  TrendingDown,
} from 'lucide-react'
import EChartBox from './echart-box'
import { DirectionBadge, ErrorBanner, SkeletonCards, StaleBanner } from './ui-states'
import { useSettings } from './settings-context'
import {
  forecastRows,
  formatDate,
  formatPercent,
  formatPrice,
  getLatestMarketRows,
  isSnapshotStale,
  sectorLabel,
  sectors,
  tickerSlug,
} from '../../lib/market-data'
import { useMarketData } from '../../lib/use-market-data'

export default function OverviewClient() {
  const { data, loading, error, sourceMode, retry } = useMarketData()
  const { settings, hydrated } = useSettings()

  const horizon = 20
  const [model, setModel] = useState('baseline')
  const [range, setRange] = useState(21)
  const [selectedTicker, setSelectedTicker] = useState('')
  const [selectedSector, setSelectedSector] = useState('all')
  const [donutHover, setDonutHover] = useState(null)

  useEffect(() => {
    if (!hydrated) return
    // Preferences arrive from localStorage after hydration and must sync the controls.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setModel(settings.defaultModel)
  }, [hydrated, settings.defaultHorizon, settings.defaultModel, settings.defaultRange])

  const marketRows = useMemo(() => (data ? getLatestMarketRows(data) : []), [data])
  const sectorTickers = useMemo(
    () => (data?.tickers || []).filter((item) => selectedSector === 'all' || item.sector === selectedSector),
    [data?.tickers, selectedSector]
  )
  const predictions = useMemo(
    () => (data ? forecastRows(horizon, model, null, data) : []),
    [data, horizon, model]
  )
  const activeTicker = useMemo(() => {
    if (!sectorTickers.length) return ''
    return sectorTickers.some((item) => item.ticker === selectedTicker)
      ? selectedTicker
      : sectorTickers[0].ticker
  }, [sectorTickers, selectedTicker])

  const kpis = useMemo(() => {
    const bullishCount = predictions.filter((row) => row.forecast?.direction === 'UP').length
    const bearishCount = predictions.length - bullishCount

    return {
      totalStocks: data?.tickers?.length ?? 0,
      bullishCount,
      bearishCount,
    }
  }, [data?.tickers?.length, predictions])

  const tickerPrices = useMemo(() => (data?.prices || [])
    .filter((row) => row.ticker === activeTicker)
    .slice(-range), [data?.prices, range, activeTicker])

  const activeTickerInfo = useMemo(
    () => marketRows.find((item) => item.ticker === activeTicker) || null,
    [marketRows, activeTicker]
  )

  const chartForecasts = useMemo(() => {
    if (!data || !activeTicker) return []
    return Array.from({ length: 20 }, (_, index) => index + 1).map((days) =>
      forecastRows(days, model, null, data).find((item) => item.ticker === activeTicker) || null
    )
  }, [data, model, activeTicker])

  const chartDataBundle = useMemo(() => {
    if (!tickerPrices.length) {
      return { option: {}, allDates: [], values: [], forecasts: [] }
    }
    const dates = tickerPrices.map((row) => row.date)
    const actual = tickerPrices.map((row) => Number(row.adj_close ?? row.close))
    const latestPrice = actual.at(-1)
    const forecasts = chartForecasts.map((row, index) => {
      const ret = row?.forecast?.value
      return { horizon: index + 1, ret, price: Number.isFinite(ret) && Number.isFinite(latestPrice) ? Number((latestPrice * (1 + ret)).toFixed(2)) : null }
    }).filter((row) => row.price !== null)
    const extraDates = forecasts.map((row) => `+${row.horizon}H`)

    const allDates = [...dates, ...extraDates]
    const actualSeriesData = [...actual, ...new Array(extraDates.length).fill(null)]
    const numFmt = settings.numberFormat
    const tz = settings.timezone

    const series = [
      {
        name: 'Harga Aktual',
        type: 'line',
        data: actualSeriesData,
        smooth: 0.15,
        showSymbol: false,
        symbolSize: 6,
        itemStyle: { color: '#16A36A' },
        lineStyle: { color: '#16A36A', width: 2.3 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(22, 163, 106, 0.16)' },
              { offset: 1, color: 'rgba(22, 163, 106, 0.0)' },
            ],
          },
        },
      },
    ]

    if (forecasts.length) {
      series.push({
        name: 'Prediksi harian (1H–20H)',
        type: 'line',
        connectNulls: true,
        data: [
          ...new Array(actual.length - 1).fill(null),
          { value: latestPrice, symbolSize: 0 },
          ...forecasts.map((row) => ({ value: row.price, symbolSize: 7 })),
        ],
        symbol: 'diamond',
        itemStyle: { color: '#8271C8', borderColor: '#FFFFFF', borderWidth: 1.5 },
        lineStyle: { color: '#8271C8', width: 2.2, type: [6, 4] },
      })
    }

    const option = {
      animationDuration: 280,
      grid: { top: 24, right: 28, bottom: 30, left: 66 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#E9EDE9',
        borderWidth: 1,
        textStyle: { color: '#202A25', fontSize: 12, fontFamily: 'Inter, sans-serif' },
        formatter: (params) => {
          if (!params?.length) return ''
          const rawLabel = params[0].axisValue
          const isForecastPoint = rawLabel.startsWith('+')
          const title = isForecastPoint
            ? `Proyeksi ${rawLabel.replace('+', '')} Hari Bursa`
            : formatDate(rawLabel, tz)

          const filtered = params.filter((item) => {
            if (item.value === null || item.value === undefined) return false
            if (!isForecastPoint && item.seriesName.startsWith('Prediksi')) return false
            return true
          })

          const lines = filtered.map((item) => {
            const forecast = forecasts.find((row) => `+${row.horizon}H` === rawLabel)
            const retPct = item.seriesName.startsWith('Prediksi') && forecast
              ? ` <small style="color:#5D4BA8;font-weight:600;">(${formatPercent(forecast.ret, 2, numFmt)})</small>`
              : ''
            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:4px;">
              <span style="display:inline-flex;align-items:center;gap:6px;color:#5B6660;">
                <span style="width:8px;height:8px;border-radius:50%;background:${item.color};"></span>
                ${item.seriesName}
              </span>
              <strong style="font-variant-numeric:tabular-nums;">${formatPrice(item.value, numFmt)}${retPct}</strong>
            </div>`
          })
          return `<div style="font-weight:600;margin-bottom:4px;">${title}</div>${lines.join('')}`
        },
      },
      legend: { show: false },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: allDates,
        axisLine: { lineStyle: { color: '#E9EDE9' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#87918B',
          fontSize: 11,
          showMaxLabel: true,
          formatter: (value) => (value.startsWith('+') ? value : value.slice(5)),
        },
      },
      yAxis: {
        type: 'value',
        scale: true,
        splitLine: { lineStyle: { color: '#EEF1EE', type: 'dashed' } },
        axisLabel: {
          color: '#87918B',
          fontSize: 11,
          formatter: (val) => new Intl.NumberFormat(numFmt === 'en' ? 'en-US' : 'id-ID').format(val),
        },
      },
      series,
    }

    const values = allDates.map((d, idx) => {
      if (d.startsWith('+')) return forecasts.find((row) => `+${row.horizon}H` === d)?.price ?? null
      return actual[idx]
    })

    return { option, allDates, values, forecasts }
  }, [tickerPrices, chartForecasts, settings.numberFormat, settings.timezone])

  const movers = useMemo(() => {
    const valid = marketRows.filter((row) => row.dailyChange !== null)
    const gainers = [...valid].sort((a, b) => b.dailyChange - a.dailyChange).slice(0, 4)
    const losers = [...valid].sort((a, b) => a.dailyChange - b.dailyChange).slice(0, 4)
    const averageChange = valid.length
      ? valid.reduce((sum, row) => sum + row.dailyChange, 0) / valid.length
      : null
    return { gainers, losers, averageChange, validCount: valid.length }
  }, [marketRows])

  const topPredictions = useMemo(() => {
    return [...predictions]
      .sort((a, b) => Math.abs(b.forecast?.value || 0) - Math.abs(a.forecast?.value || 0))
      .slice(0, 6)
  }, [predictions])

  const predictedGainers = useMemo(() => predictions.filter((row) => (row.forecast?.value ?? 0) > 0)
    .sort((a, b) => b.forecast.value - a.forecast.value).slice(0, 5), [predictions])
  const predictedLosers = useMemo(() => predictions.filter((row) => (row.forecast?.value ?? 0) < 0)
    .sort((a, b) => a.forecast.value - b.forecast.value).slice(0, 5), [predictions])
  const modelPredictionCounts = useMemo(() => {
    const rows = data ? forecastRows(horizon, model, null, data) : []
    return { name: model === 'baseline' ? 'Regresi' : 'Boosting', naik: rows.filter((r) => ['up', 'UP'].includes(r.forecast?.direction)).length, turun: rows.filter((r) => ['down', 'DOWN_OR_FLAT'].includes(r.forecast?.direction)).length, total: rows.length, version: rows[0]?.forecast?.version ?? 1 }
  }, [data, horizon, model])

  const sectorSummary = useMemo(() => {
    return sectors.map((sector) => {
      const rows = marketRows.filter((item) => item.sector === sector.id)
      const predRows = predictions.filter((item) => item.sector === sector.id)
      const avgDaily =
        rows.length > 0
          ? rows.reduce((sum, item) => sum + (item.dailyChange || 0), 0) / rows.length
          : 0
      const avgPred =
        predRows.length > 0
          ? predRows.reduce((sum, item) => sum + (item.forecast?.value || 0), 0) / predRows.length
          : 0
      return { ...sector, count: rows.length, avgDaily, avgPred }
    })
  }, [marketRows, predictions])

  const stale = isSnapshotStale(data?.as_of)

  return (
    <div className="page-stack">
      <div className="page-top">
        <div>
          <h1>Ringkasan Pasar</h1>
          <p className="page-subtitle">
            Ikhtisar pergerakan {kpis.totalStocks || 50} saham BEI dan inferensi ML per {formatDate(data?.as_of, settings.timezone)}.
          </p>
        </div>

        <div className="page-controls">
          <div className="control-cluster">
            <span className="control-cluster-label">Model</span>
            <div className="segmented" role="group" aria-label="Pilih model ML">
              <button
                type="button"
                aria-pressed={model === 'baseline'}
                className={model === 'baseline' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setModel('baseline')}
              >
                Regresi
              </button>
              <button
                type="button"
                aria-pressed={model === 'boosting'}
                className={model === 'boosting' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setModel('boosting')}
              >
                Boosting
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={retry} />}
      {stale && data?.as_of && <StaleBanner asOf={data.as_of} sourceMode={sourceMode} timezone={settings.timezone} />}

      {loading && !data ? (
        <SkeletonCards count={4} />
      ) : (
        <section className="kpi-grid" aria-label="Indikator utama pasar">
          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="card-label kpi-heading">Jumlah Saham</span>
              <span className="kpi-icon is-primary">
                <Layers3 size={18} strokeWidth={1.8} />
              </span>
            </div>
            <div className="kpi-value">{kpis.totalStocks}</div>
            <div className="kpi-meta"><span>Saham dengan data di dashboard</span></div>
          </article>

          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="card-label kpi-heading">Rata-rata Kenaikan Seluruh Saham</span>
              <span className={`kpi-icon ${movers.averageChange >= 0 ? 'is-positive' : 'is-negative'}`}>
                {movers.averageChange >= 0 ? <TrendingUp size={18} strokeWidth={1.8} /> : <TrendingDown size={18} strokeWidth={1.8} />}
              </span>
            </div>
            <div className={`kpi-value ${movers.averageChange >= 0 ? 'text-positive' : 'text-negative'}`}>
              {movers.averageChange !== null ? formatPercent(movers.averageChange, 2, settings.numberFormat) : '—'}
            </div>
            <div className="kpi-meta"><span>Rata-rata perubahan 1 sesi · {movers.validCount} saham</span></div>
          </article>

          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="card-label kpi-heading">Kandidat Berpotensi Naik · 20H</span>
              <span className="kpi-icon is-positive">
                <TrendingUp size={18} strokeWidth={1.8} />
              </span>
            </div>
            {predictedGainers[0] ? <Link className="kpi-value text-positive" href={`/stocks/${tickerSlug(predictedGainers[0].ticker)}/`}>{tickerSlug(predictedGainers[0].ticker)}</Link> : <div className="kpi-value">—</div>}
            <div className="kpi-meta"><span>{predictedGainers[0]?.company || 'Belum ada prediksi'}</span><br /><span className="text-positive">{predictedGainers[0] ? `Estimasi ${formatPercent(predictedGainers[0].forecast.value, 2, settings.numberFormat)} · ${model === 'baseline' ? 'Regresi' : 'Boosting'}` : 'Belum ada data'}</span></div>
          </article>

          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="card-label kpi-heading">Kandidat Berpotensi Turun · 20H</span>
              <span className="kpi-icon is-negative">
                <TrendingDown size={18} strokeWidth={1.8} />
              </span>
            </div>
            {predictedLosers[0] ? <Link className="kpi-value text-negative" href={`/stocks/${tickerSlug(predictedLosers[0].ticker)}/`}>{tickerSlug(predictedLosers[0].ticker)}</Link> : <div className="kpi-value">—</div>}
            <div className="kpi-meta"><span>{predictedLosers[0]?.company || 'Belum ada prediksi'}</span><br /><span className="text-negative">{predictedLosers[0] ? `Estimasi ${formatPercent(predictedLosers[0].forecast.value, 2, settings.numberFormat)} · ${model === 'baseline' ? 'Regresi' : 'Boosting'}` : 'Belum ada data'}</span></div>
          </article>
        </section>
      )}
      <p className="small-meta" style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Info size={13} strokeWidth={1.8} aria-hidden="true" style={{ flex: 'none' }} /><span>Prediksi model 20 hari bursa sebagai bahan analisis, bukan rekomendasi transaksi.</span></p>

      <section className="card overview-ticker-chart">
        <div className="card-head overview-chart-head">
          <div className="overview-chart-title">
            <div className="overview-chart-heading-row">
              <h2 className="card-title">Performa Historis &amp; Prediksi Saham</h2>
              {activeTickerInfo && (
                <Link
                  href={`/stocks/${tickerSlug(activeTickerInfo.ticker)}/`}
                  className="overview-ticker-pill"
                >
                  <strong>{tickerSlug(activeTickerInfo.ticker)}</strong>
                  <span>{formatPrice(activeTickerInfo.close, settings.numberFormat)}</span>
                  {activeTickerInfo.dailyChange !== null && (
                    <b className={activeTickerInfo.dailyChange >= 0 ? 'text-positive' : 'text-negative'}>
                      {formatPercent(activeTickerInfo.dailyChange, 2, settings.numberFormat)}
                    </b>
                  )}
                </Link>
              )}
            </div>
            <p className="card-sub">
              {activeTickerInfo
                ? `${activeTickerInfo.company} · ${sectorLabel(activeTickerInfo.sector)}`
                : 'Harga aktual dan proyeksi per hari bursa 1H sampai 20H.'}
            </p>
          </div>

          <div className="chart-filter-group chart-period-group">
            <span className="chart-filter-label">Riwayat Aktual</span>
            <fieldset className="segmented chart-range-radio">
              <legend className="sr-only">Rentang data aktual</legend>
              {[[21, '1 bln'], [42, '2 bln'], [63, '3 bln']].map(([days, label]) => (
                <label key={days} className={range === days ? 'seg-btn active' : 'seg-btn'}>
                  <input
                    type="radio"
                    name="overview-range"
                    value={days}
                    checked={range === days}
                    onChange={() => setRange(days)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
          </div>
        </div>

        <div className="overview-filter-bar" role="region" aria-label="Filter grafik saham">
          <div className="select-field">
            <label htmlFor="overview-sector-select" className="chart-filter-label">
              Sektor
            </label>
            <div className="select-control">
              <Layers3 size={15} className="select-leading-icon" aria-hidden="true" />
              <select
                id="overview-sector-select"
                value={selectedSector}
                onChange={(event) => setSelectedSector(event.target.value)}
              >
                <option value="all">Semua sektor ({data?.tickers?.length ?? 50})</option>
                {[...new Set((data?.tickers || []).map((item) => item.sector))].sort().map((sector) => (
                  <option key={sector} value={sector}>
                    {sectorLabel(sector)}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="select-chevron" aria-hidden="true" />
            </div>
          </div>

          <div className="select-field">
            <label htmlFor="overview-ticker-select" className="chart-filter-label">
              Ticker
            </label>
            <div className="select-control">
              <TrendingUp size={15} className="select-leading-icon" aria-hidden="true" />
              <select
                id="overview-ticker-select"
                value={activeTicker}
                onChange={(event) => setSelectedTicker(event.target.value)}
              >
                {sectorTickers.map((item) => (
                  <option key={item.ticker} value={item.ticker}>
                    {tickerSlug(item.ticker)} · {item.company}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="select-chevron" aria-hidden="true" />
            </div>
          </div>

          <div className="chart-filter-group chart-horizon-group">
            <span className="chart-filter-label">Titik prediksi</span>
            <span className="forecast-range-chip"><i aria-hidden="true" />1H sampai 20H</span>
          </div>
        </div>

        <EChartBox
          option={chartDataBundle.option}
          height={330}
          loading={loading && !data}
          empty={!tickerPrices.length}
          ariaLabel={`Grafik harga aktual dan proyeksi ${activeTicker ? tickerSlug(activeTicker) : 'saham'}. Gunakan tombol panah kiri dan kanan untuk menelusuri titik data.`}
          keyboardLength={chartDataBundle.allDates.length}
          formatAnnouncement={(idx) => {
            const d = chartDataBundle.allDates[idx]
            const val = chartDataBundle.values[idx]
            const dateLabel = d?.startsWith('+') ? `Proyeksi ${d}` : formatDate(d, settings.timezone)
            return `${dateLabel}: ${formatPrice(val, settings.numberFormat)}`
          }}
        />
        <div className="chart-caption-row overview-chart-legend">
          <span>
            <i className="legend-dot is-actual" /> Aktual ({tickerPrices.length} sesi)
          </span>
          <span><i className="legend-line is-5h" /> Prediksi per hari (1H–20H, {chartDataBundle.forecasts.length}/20 titik)</span>
        </div>
      </section>

      {/* Bottom Asymmetrical Section: Gainers/Losers + Latest Predictions + Sector Summary */}
      <section className="overview-bottom-grid">
        <article className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Sentimen Model AI</h2>
              <p className="card-sub">Distribusi klasifikasi {modelPredictionCounts.name} pada horizon {horizon} hari.</p>
            </div>
            <span className="model-version-badge">v{modelPredictionCounts.version ?? 1}</span>
          </div>
          {(() => {
            const logistic = modelPredictionCounts || {naik: 0, turun: 0, total: 0}
            const upPct = logistic.total ? logistic.naik / logistic.total * 100 : 0
            const circumference = 2 * Math.PI * 76
            const upLength = circumference * logistic.naik / Math.max(logistic.total, 1)
            const downLength = circumference * logistic.turun / Math.max(logistic.total, 1)
            return <div className="prediction-donut-single">
              <div className="prediction-donut-wrap">
                <svg className="prediction-donut" viewBox="0 0 180 180" role="group" aria-label={`Klasifikasi ${modelPredictionCounts.name}`}>
                  <circle className="donut-track" cx="90" cy="90" r="76" />
                  <circle className="donut-segment donut-segment-up" cx="90" cy="90" r="76" strokeDasharray={`${Math.max(upLength - 4, 0)} ${circumference}`} transform="rotate(-90 90 90)" tabIndex={0} aria-label={`Naik ${logistic.naik} saham, ${upPct.toFixed(1)} persen`} onMouseEnter={() => setDonutHover('up')} onMouseLeave={() => setDonutHover(null)} onFocus={() => setDonutHover('up')} onBlur={() => setDonutHover(null)} />
                  <circle className="donut-segment donut-segment-down" cx="90" cy="90" r="76" strokeDasharray={`${Math.max(downLength - 4, 0)} ${circumference}`} strokeDashoffset={-upLength} transform="rotate(-90 90 90)" tabIndex={0} aria-label={`Turun atau datar ${logistic.turun} saham, ${(100 - upPct).toFixed(1)} persen`} onMouseEnter={() => setDonutHover('down')} onMouseLeave={() => setDonutHover(null)} onFocus={() => setDonutHover('down')} onBlur={() => setDonutHover(null)} />
                  <text className="donut-center-count" x="90" y="86" textAnchor="middle">{logistic.total}</text><text className="donut-center-label" x="90" y="108" textAnchor="middle">saham</text>
                </svg>
                {donutHover && <div className="prediction-donut-tooltip" role="status">{donutHover === 'up' ? `Naik · ${logistic.naik} saham · ${upPct.toFixed(1)}%` : `Turun / datar · ${logistic.turun} saham · ${(100 - upPct).toFixed(1)}%`}</div>}
              </div>
              <div className="donut-legend"><span className="donut-up"><i />Bullish (Naik) · {logistic.naik}</span><span className="donut-down"><i />Bearish / Datar · {logistic.turun}</span></div>
            </div>
          })()}
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Top 5 Saham Naik ({horizon}H)</h2>
              <p className="card-sub">Saham dengan estimasi return positif tertinggi.</p>
            </div>
            <Link href="/predictions/" className="text-action-link">
              Tabel lengkap <ArrowRight size={14} />
            </Link>
          </div>

          <div className="compact-list movers-list">
            {predictedGainers.map((row) => (
              <Link key={row.ticker} href={`/stocks/${tickerSlug(row.ticker)}/`} className="compact-row">
                <span className="compact-row-left"><strong>{tickerSlug(row.ticker)}</strong><small>{sectorLabel(row.sector)}</small></span>
                <span className="compact-row-right"><b className="text-positive">{formatPercent(row.forecast.value, 2, settings.numberFormat)}</b><small>{row.price ? formatPrice(row.price, settings.numberFormat) : '—'}</small></span>
              </Link>
            ))}
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Top 5 Saham Turun ({horizon}H)</h2>
              <p className="card-sub">Saham dengan estimasi return negatif terdalam.</p>
            </div>
          </div>

          <div className="compact-list">
            {predictedLosers.map((row) => (
              <Link key={row.ticker} href={`/stocks/${tickerSlug(row.ticker)}/`} className="compact-row">
                <span className="compact-row-left"><strong>{tickerSlug(row.ticker)}</strong><small>{sectorLabel(row.sector)}</small></span>
                <span className="compact-row-right"><b className="text-negative">{formatPercent(row.forecast.value, 2, settings.numberFormat)}</b><small>{row.price ? formatPrice(row.price, settings.numberFormat) : '—'}</small></span>
              </Link>
            ))}
          </div>
        </article>
      </section>
    </div>
  )
}
