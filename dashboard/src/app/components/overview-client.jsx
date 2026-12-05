'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BrainCircuit,
  Layers3,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import EChartBox from './echart-box'
import { DirectionBadge, ErrorBanner, SkeletonCards, StaleBanner } from './ui-states'
import { useSettings } from './settings-context'
import {
  buildCompositeIndexSeries,
  forecastRows,
  formatDate,
  formatNumber,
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
  const { data, loading, error, retry } = useMarketData()
  const { settings, hydrated } = useSettings()

  const [horizon, setHorizon] = useState(5)
  const [model, setModel] = useState('baseline')
  const [range, setRange] = useState(90)

  useEffect(() => {
    if (!hydrated) return
    // Preferences arrive from localStorage after hydration and must sync the controls.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHorizon(settings.defaultHorizon)
    setModel(settings.defaultModel)
    setRange(settings.defaultRange)
  }, [hydrated, settings.defaultHorizon, settings.defaultModel, settings.defaultRange])

  const marketRows = useMemo(() => (data ? getLatestMarketRows(data) : []), [data])
  const predictions = useMemo(
    () => (data ? forecastRows(horizon, model, null, data) : []),
    [data, horizon, model]
  )
  const compositeSeries = useMemo(
    () => (data ? buildCompositeIndexSeries(data, range) : []),
    [data, range]
  )

  const kpis = useMemo(() => {
    const latestIdx = compositeSeries.at(-1)?.value ?? null
    const prevIdx = compositeSeries.length >= 2 ? compositeSeries.at(-2)?.value : null
    const idxChange =
      latestIdx !== null && prevIdx && prevIdx > 0 ? (latestIdx - prevIdx) / prevIdx : null

    const bullishCount = predictions.filter((row) => row.forecast?.direction === 'UP').length
    const bearishCount = predictions.length - bullishCount
    const bullishShare = predictions.length ? bullishCount / predictions.length : 0
    const bearishShare = predictions.length ? bearishCount / predictions.length : 0

    return {
      latestIdx,
      idxChange,
      totalStocks: data?.tickers?.length ?? 0,
      bullishCount,
      bearishCount,
      bullishShare,
      bearishShare,
    }
  }, [compositeSeries, data?.tickers?.length, predictions])

  const compositeChartOption = useMemo(() => {
    if (!compositeSeries.length) return {}
    const dates = compositeSeries.map((pt) => pt.date)
    const actuals = compositeSeries.map((pt) => pt.value)
    const lastVal = actuals.at(-1)

    const avgReturnByHorizon = [3, 5, 7].map((h) => {
      const rows = forecastRows(h, model, null, data)
      const avg =
        rows.length > 0
          ? rows.reduce((sum, item) => sum + (item.forecast?.value || 0), 0) / rows.length
          : 0
      return { h, value: Number((lastVal * (1 + avg)).toFixed(2)) }
    })

    const predicted = new Array(actuals.length).fill(null)
    predicted[actuals.length - 1] = lastVal
    for (const pt of avgReturnByHorizon) {
      dates.push(`+${pt.h}H`)
      actuals.push(null)
      predicted.push(pt.value)
    }

    return {
      animationDuration: 280,
      grid: { top: 28, right: 20, bottom: 30, left: 52 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#E9EDE9',
        borderWidth: 1,
        textStyle: { color: '#202A25', fontSize: 12 },
        formatter: (params) => {
          if (!params?.length) return ''
          const raw = params[0].axisValue
          const title = raw.startsWith('+')
            ? `Proyeksi Rata-Rata ${raw.replace('+', '')} Bursa`
            : formatDate(raw, settings.timezone)
          const rows = params
            .filter((item) => item.value !== null && item.value !== undefined)
            .map(
              (item) =>
                `<div style="display:flex;justify-content:space-between;gap:14px;margin-top:4px;">
                  <span style="color:#5B6660;">${item.seriesName}</span>
                  <strong>${formatNumber(item.value, 2, settings.numberFormat)}</strong>
                </div>`
            )
          return `<div style="font-weight:600;margin-bottom:4px;">${title}</div>${rows.join('')}`
        },
      },
      legend: {
        top: 0,
        right: 8,
        textStyle: { color: '#5B6660', fontSize: 12 },
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: dates,
        axisLine: { lineStyle: { color: '#E9EDE9' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#87918B',
          fontSize: 11,
          formatter: (val) => (val.startsWith('+') ? val : val.slice(5)),
        },
      },
      yAxis: {
        type: 'value',
        scale: true,
        splitLine: { lineStyle: { color: '#EEF1EE', type: 'dashed' } },
        axisLabel: { color: '#87918B', fontSize: 11 },
      },
      series: [
        {
          name: 'Indeks Komposit (Base 100)',
          type: 'line',
          data: actuals,
          smooth: 0.15,
          showSymbol: false,
          itemStyle: { color: '#16A36A' },
          lineStyle: { color: '#16A36A', width: 2.2 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(22, 163, 106, 0.15)' },
                { offset: 1, color: 'rgba(22, 163, 106, 0)' },
              ],
            },
          },
        },
        {
          name: 'Proyeksi Rata-Rata ML',
          type: 'line',
          data: predicted,
          symbol: 'circle',
          symbolSize: 7,
          itemStyle: { color: '#8271C8' },
          lineStyle: { color: '#8271C8', width: 2, type: 'dashed' },
        },
      ],
    }
  }, [compositeSeries, data, model, settings.numberFormat, settings.timezone])

  const sentimentOption = useMemo(() => {
    return {
      animationDuration: 260,
      tooltip: {
        trigger: 'item',
        backgroundColor: '#FFFFFF',
        borderColor: '#E9EDE9',
        borderWidth: 1,
        textStyle: { color: '#202A25', fontSize: 12 },
        formatter: '{b}: <strong>{c} saham</strong> ({d}%)',
      },
      legend: {
        bottom: 0,
        textStyle: { color: '#5B6660', fontSize: 12 },
      },
      series: [
        {
          name: 'Distribusi Sinyal',
          type: 'pie',
          radius: ['56%', '78%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: '#FFFFFF', borderWidth: 2 },
          label: { show: false },
          data: [
            { value: kpis.bullishCount, name: 'Bullish (Naik)', itemStyle: { color: '#16A36A' } },
            {
              value: kpis.bearishCount,
              name: 'Bearish / Datar',
              itemStyle: { color: '#E05252' },
            },
          ],
        },
      ],
    }
  }, [kpis.bearishCount, kpis.bullishCount])

  const movers = useMemo(() => {
    const valid = marketRows.filter((row) => row.dailyChange !== null)
    const gainers = [...valid].sort((a, b) => b.dailyChange - a.dailyChange).slice(0, 4)
    const losers = [...valid].sort((a, b) => a.dailyChange - b.dailyChange).slice(0, 4)
    return { gainers, losers }
  }, [marketRows])

  const topPredictions = useMemo(() => {
    return [...predictions]
      .sort((a, b) => Math.abs(b.forecast?.value || 0) - Math.abs(a.forecast?.value || 0))
      .slice(0, 6)
  }, [predictions])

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
          <div className="segmented" role="group" aria-label="Pilih horizon prediksi">
            {[3, 5, 7].map((h) => (
              <button
                key={h}
                type="button"
                className={horizon === h ? 'seg-btn active' : 'seg-btn'}
                onClick={() => setHorizon(h)}
              >
                {h}H
              </button>
            ))}
          </div>

          <div className="segmented" role="group" aria-label="Pilih model ML">
            <button
              type="button"
              className={model === 'baseline' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => setModel('baseline')}
            >
              Regresi
            </button>
            <button
              type="button"
              className={model === 'boosting' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => setModel('boosting')}
            >
              Boosting
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={retry} />}
      {stale && data?.as_of && <StaleBanner asOf={data.as_of} timezone={settings.timezone} />}

      {loading && !data ? (
        <SkeletonCards count={4} />
      ) : (
        <section className="kpi-grid" aria-label="Indikator utama pasar">
          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="card-label">Indeks Komposit (50 Saham)</span>
              <span className="kpi-icon is-primary">
                <Activity size={18} strokeWidth={1.8} />
              </span>
            </div>
            <div className="kpi-value">
              {kpis.latestIdx !== null ? formatNumber(kpis.latestIdx, 2, settings.numberFormat) : '—'}
            </div>
            <div className="kpi-meta">
              {kpis.idxChange !== null && (
                <DirectionBadge
                  direction={kpis.idxChange >= 0 ? 'UP' : 'DOWN_OR_FLAT'}
                />
              )}
              <span className="tabular">
                {kpis.idxChange !== null
                  ? `${formatPercent(kpis.idxChange, 2, settings.numberFormat)} vs sesi lalu`
                  : 'Basis 100 awal periode'}
              </span>
            </div>
          </article>

          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="card-label">Saham Dipantau</span>
              <span className="kpi-icon">
                <Layers3 size={18} strokeWidth={1.8} />
              </span>
            </div>
            <div className="kpi-value">{kpis.totalStocks}</div>
            <div className="kpi-meta">
              <span>{sectors.length} sektor utama IDX · 3 horizon</span>
            </div>
          </article>

          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="card-label">Sinyal Bullish ({horizon}H)</span>
              <span className="kpi-icon is-positive">
                <TrendingUp size={18} strokeWidth={1.8} />
              </span>
            </div>
            <div className="kpi-value text-positive">{kpis.bullishCount}</div>
            <div className="kpi-meta">
              <ArrowUpRight size={14} className="text-positive" aria-hidden="true" />
              <span className="tabular">
                {formatPercent(kpis.bullishShare, 1, settings.numberFormat, false)} dari emiten
              </span>
            </div>
          </article>

          <article className="card kpi-card">
            <div className="kpi-top">
              <span className="card-label">Sinyal Bearish / Datar</span>
              <span className="kpi-icon is-negative">
                <TrendingDown size={18} strokeWidth={1.8} />
              </span>
            </div>
            <div className="kpi-value text-negative">{kpis.bearishCount}</div>
            <div className="kpi-meta">
              <ArrowDownRight size={14} className="text-negative" aria-hidden="true" />
              <span className="tabular">
                {formatPercent(kpis.bearishShare, 1, settings.numberFormat, false)} dari emiten
              </span>
            </div>
          </article>
        </section>
      )}

      {/* Asymmetrical Main Chart (65-70%) + Sentiment Panel (30-35%) */}
      <section className="overview-main-grid">
        <article className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Performa Historis &amp; Proyeksi Pasar</h2>
              <p className="card-sub">
                Indeks komposit equal-weighted (Base 100) dibanding proyeksi rata-rata {model === 'boosting' ? 'Boosting' : 'Regresi'}.
              </p>
            </div>
            <div className="segmented" role="group" aria-label="Rentang waktu grafik">
              {[30, 60, 90].map((r) => (
                <button
                  key={r}
                  type="button"
                  className={range === r ? 'seg-btn active' : 'seg-btn'}
                  onClick={() => setRange(r)}
                >
                  {r}H
                </button>
              ))}
            </div>
          </div>

          <EChartBox
            option={compositeChartOption}
            height={300}
            loading={loading && !data}
            empty={!compositeSeries.length}
            ariaLabel="Grafik indeks komposit historis dan proyeksi ML"
            keyboardLength={compositeSeries.length}
            formatAnnouncement={(idx) => {
              const pt = compositeSeries[idx]
              return pt ? `${formatDate(pt.date, settings.timezone)}: indeks ${pt.value}` : ''
            }}
          />

          <div className="chart-caption-row">
            <span>
              <i className="legend-dot is-actual" /> Nilai historis aktual ({range} sesi)
            </span>
            <span>
              <i className="legend-dot is-predicted" /> Proyeksi ML (+3H, +5H, +7H)
            </span>
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Sentimen Model AI</h2>
              <p className="card-sub">
                Distribusi arah pada horizon {horizon} hari ({model === 'boosting' ? 'HistGB' : 'Logistik'}).
              </p>
            </div>
            <span className="ml-pill">
              <BrainCircuit size={13} strokeWidth={2} />
              <span>v1</span>
            </span>
          </div>

          <EChartBox
            option={sentimentOption}
            height={235}
            loading={loading && !data}
            empty={!predictions.length}
            ariaLabel="Diagram donat distribusi sinyal bullish dan bearish"
          />

          <div className="sector-summary-item">
            <div>
              <strong>Pemeriksaan Drift Fitur</strong>
              <small>
                {data?.drift?.drifted_sector_features ?? '—'} dari{' '}
                {data?.drift?.checked_sector_features ?? '—'} pasangan sektor-fitur berubah
              </small>
            </div>
            <Link href="/model-performance/" className="text-action-link">
              Tinjau <ArrowRight size={14} />
            </Link>
          </div>
        </article>
      </section>

      {/* Bottom Asymmetrical Section: Gainers/Losers + Latest Predictions + Sector Summary */}
      <section className="overview-bottom-grid">
        <article className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Penggerak Harian</h2>
              <p className="card-sub">Perubahan 1 sesi terakhir dari penutupan sebelumnya.</p>
            </div>
            <Link href="/market/" className="text-action-link">
              Semua <ArrowRight size={14} />
            </Link>
          </div>

          <div className="mover-columns">
            <div>
              <h3 className="mover-subhead">Top Gainers</h3>
              <div className="compact-list">
                {movers.gainers.map((row) => (
                  <Link key={row.ticker} href={`/stocks/${tickerSlug(row.ticker)}/`} className="compact-row">
                    <span className="compact-row-left">
                      <strong>{tickerSlug(row.ticker)}</strong>
                      <small>{row.company}</small>
                    </span>
                    <span className="compact-row-right">
                      <b className="text-positive">{formatPercent(row.dailyChange, 2, settings.numberFormat)}</b>
                      <small>{formatPrice(row.close, settings.numberFormat)}</small>
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mover-subhead">Top Losers</h3>
              <div className="compact-list">
                {movers.losers.map((row) => (
                  <Link key={row.ticker} href={`/stocks/${tickerSlug(row.ticker)}/`} className="compact-row">
                    <span className="compact-row-left">
                      <strong>{tickerSlug(row.ticker)}</strong>
                      <small>{row.company}</small>
                    </span>
                    <span className="compact-row-right">
                      <b className="text-negative">{formatPercent(row.dailyChange, 2, settings.numberFormat)}</b>
                      <small>{formatPrice(row.close, settings.numberFormat)}</small>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Prediksi AI Terbaru ({horizon}H)</h2>
              <p className="card-sub">Magnitudo estimasi return terbesar (bukan saran transaksi).</p>
            </div>
            <Link href="/predictions/" className="text-action-link">
              Tabel lengkap <ArrowRight size={14} />
            </Link>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Saham</th>
                  <th>Harga</th>
                  <th>Estimasi Return</th>
                  <th>Arah</th>
                </tr>
              </thead>
              <tbody>
                {topPredictions.map((row) => (
                  <tr key={row.ticker}>
                    <td>
                      <Link href={`/stocks/${tickerSlug(row.ticker)}/`} className="ticker-cell">
                        <span className="ticker-badge">{tickerSlug(row.ticker).slice(0, 2)}</span>
                        <span>
                          <strong>{tickerSlug(row.ticker)}</strong>
                          <small>{sectorLabel(row.sector)}</small>
                        </span>
                      </Link>
                    </td>
                    <td className="tabular">{row.price ? formatPrice(row.price, settings.numberFormat) : '—'}</td>
                    <td
                      className={`tabular ${
                        row.forecast.value >= 0 ? 'text-positive' : 'text-negative'
                      }`}
                    >
                      {formatPercent(row.forecast.value, 2, settings.numberFormat)}
                    </td>
                    <td>
                      <DirectionBadge direction={row.forecast.direction} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Ringkasan Sektor</h2>
              <p className="card-sub">Rata-rata harian &amp; estimasi {horizon}H.</p>
            </div>
          </div>

          <div className="sector-summary-list">
            {sectorSummary.map((item) => (
              <div key={item.id} className="sector-summary-item">
                <div>
                  <strong>{item.label}</strong>
                  <small>{item.count} emiten dipantau</small>
                </div>
                <div className="compact-row-right">
                  <b className={item.avgDaily >= 0 ? 'text-positive' : 'text-negative'}>
                    {formatPercent(item.avgDaily, 2, settings.numberFormat)}
                  </b>
                  <small className="text-prediction">
                    ML {formatPercent(item.avgPred, 2, settings.numberFormat)}
                  </small>
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  )
}
