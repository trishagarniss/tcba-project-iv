'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, Info } from 'lucide-react'
import PriceChart from './price-chart'
import {
  formatCompactVolume,
  formatDate,
  formatPercent,
  formatPrice,
  sectorLabel,
} from '../../lib/format'

export default function StockDetailView({ ticker, initialSnapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot)
  const [selectedHorizon, setSelectedHorizon] = useState(5)
  const [tableModel, setTableModel] = useState('ALL')

  useEffect(() => {
    let cancelled = false
    const endpoint = process.env.NEXT_PUBLIC_DASHBOARD_API_URL || '/market-snapshot.json'
    fetch(endpoint, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) return null
        return response.json()
      })
      .then((data) => {
        if (!cancelled && data) setSnapshot(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const fullTicker = `${ticker.toUpperCase()}.JK`
  const company = useMemo(
    () => (snapshot?.tickers || []).find((item) => item.ticker === fullTicker),
    [snapshot, fullTicker],
  )

  const points = useMemo(
    () =>
      (snapshot?.prices || [])
        .filter((item) => item.ticker === fullTicker)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)))
        .slice(-90),
    [snapshot, fullTicker],
  )

  const last = points.at(-1)
  const prior = points.at(-2)
  const first = points.at(0)
  const lastAdjClose = last ? Number(last.adj_close ?? last.close) : null
  const change =
    last && prior && Number(prior.adj_close)
      ? Number(last.adj_close) / Number(prior.adj_close) - 1
      : null

  const periodStats = useMemo(() => {
    if (!points.length) return null
    let high90 = -Infinity
    let low90 = Infinity
    for (const p of points) {
      const h = Number(p.high ?? p.adj_close)
      const l = Number(p.low ?? p.adj_close)
      if (Number.isFinite(h) && h > high90) high90 = h
      if (Number.isFinite(l) && l < low90) low90 = l
    }
    const return90 =
      first && last && Number(first.adj_close) > 0
        ? Number(last.adj_close) / Number(first.adj_close) - 1
        : null
    return {
      high90: Number.isFinite(high90) ? high90 : null,
      low90: Number.isFinite(low90) ? low90 : null,
      return90,
    }
  }, [points, first, last])

  const tickerPredictions = useMemo(() => {
    const byHorizon = new Map()
    for (const row of snapshot?.predictions || []) {
      if (row.ticker !== fullTicker) continue
      byHorizon.set(Number(row.horizon_trading_days), row)
    }
    return Array.from(byHorizon.values()).sort(
      (a, b) => Number(a.horizon_trading_days) - Number(b.horizon_trading_days),
    )
  }, [snapshot, fullTicker])

  const keyProjections = useMemo(() => {
    const horizons = [1, 5, 10, 20]
    const matched = horizons
      .map((h) => tickerPredictions.find((row) => Number(row.horizon_trading_days) === h))
      .filter(Boolean)
    return matched.length ? matched : tickerPredictions.slice(0, 4)
  }, [tickerPredictions])

  const selectedProjection = useMemo(
    () =>
      tickerPredictions.find((row) => Number(row.horizon_trading_days) === selectedHorizon) ||
      keyProjections[0],
    [tickerPredictions, selectedHorizon, keyProjections],
  )

  const impliedPrice = (ret) => {
    const r = Number(ret)
    if (!Number.isFinite(lastAdjClose) || !Number.isFinite(r)) return '—'
    return formatPrice(lastAdjClose * (1 + r))
  }

  return (
    <div className="page-wrap page-wrap-wide">
      <div className="page-date">
        <Link href="/stocks/" className="back-link">
          <ArrowLeft size={14} /> Daftar saham
        </Link>
      </div>

      <section className="stock-profile-heading">
        <div className="stock-monogram">{ticker.slice(0, 2)}</div>
        <div className="stock-profile-name">
          <p className="eyebrow">
            {company ? sectorLabel(company.sector) : '—'} <span> / </span>{' '}
            {company?.sector_code || 'IDX'}
          </p>
          <h1>
            <strong>{ticker}</strong>
          </h1>
          <p>
            {company?.company || fullTicker} <span className="ticker-suffix">· {fullTicker}</span>
          </p>
        </div>
        <div className="stock-current">
          <span>ADJ. CLOSE TERAKHIR</span>
          <strong>{last ? formatPrice(last.adj_close) : '—'}</strong>
          <small>{formatDate(last?.date)}</small>
          {change !== null && (
            <b className={change >= 0 ? 'positive' : 'negative'}>
              {formatPercent(change)} sesi terakhir
            </b>
          )}
        </div>
      </section>

      <section className="stock-ohlcv-grid" aria-label="Ringkasan harga terakhir">
        {[
          ['Open', last?.open],
          ['High', last?.high],
          ['Low', last?.low],
          ['Close', last?.close],
          ['Volume', last?.volume],
        ].map(([label, value]) => (
          <article className="stock-ohlcv-card" key={label}>
            <span>{label}</span>
            <strong>
              {label === 'Volume'
                ? value == null
                  ? '—'
                  : formatCompactVolume(value)
                : value == null
                  ? '—'
                  : formatPrice(value)}
            </strong>
          </article>
        ))}
      </section>

      <section className="stock-detail-grid">
        <article className="content-section stock-chart-section">
          <div className="section-head">
            <div>
              <p className="eyebrow">HARGA HISTORIS</p>
              <h2>
                <strong>Adjusted Close</strong>
              </h2>
            </div>
            <span className="small-meta">{points.length} sesi · data harian</span>
          </div>
          {points.length ? (
            <>
              <PriceChart points={points} label="Adjusted close" />
              {periodStats && (
                <div className="horizon-list" style={{ marginTop: 14 }}>
                  <div className="horizon-row">
                    <strong>{points.length}H</strong>
                    <span>
                      <b>{periodStats.high90 ? formatPrice(periodStats.high90) : '—'}</b>
                      <small>Tertinggi periode</small>
                    </span>
                    <span>
                      <b>{periodStats.low90 ? formatPrice(periodStats.low90) : '—'}</b>
                      <small>Terendah periode</small>
                    </span>
                    <span>
                      <b
                        className={
                          periodStats.return90 === null
                            ? ''
                            : periodStats.return90 >= 0
                              ? 'positive'
                              : 'negative'
                        }
                      >
                        {periodStats.return90 !== null
                          ? formatPercent(periodStats.return90)
                          : '—'}
                      </b>
                      <small>Perubahan periode</small>
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="state-box">Data harga ticker belum tersedia pada snapshot.</div>
          )}
        </article>

        <article className="content-section stock-projection-section">
          <div className="section-head">
            <div>
              <p className="eyebrow">HASIL INFERENSI</p>
              <h2>
                <strong>Ringkasan Horizon</strong>
              </h2>
            </div>
            {tickerPredictions.length > 0 && (
              <label className="filter-group" aria-label="Pilih horizon">
                <select
                  value={selectedHorizon}
                  onChange={(event) => setSelectedHorizon(Number(event.target.value))}
                >
                  {tickerPredictions.map((row) => (
                    <option
                      key={row.horizon_trading_days}
                      value={Number(row.horizon_trading_days)}
                    >
                      {row.horizon_trading_days}H
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <p className="stock-panel-copy">
            Perbandingan estimasi return, peluang naik, dan target harga indikatif.
          </p>

          {selectedProjection && (
            <div className="horizon-list">
              <div className="horizon-row">
                <strong>
                  {selectedProjection.horizon_trading_days}H
                  <small>Dipilih</small>
                </strong>
                <span>
                  <b
                    className={
                      Number(selectedProjection.predicted_return) >= 0 ? 'positive' : 'negative'
                    }
                  >
                    {formatPercent(selectedProjection.predicted_return)}
                  </b>
                  <small>Regresi · {impliedPrice(selectedProjection.predicted_return)}</small>
                </span>
                <span>
                  <b>{formatPercent(selectedProjection.probability_up, 1)}</b>
                  <small>Peluang naik (Logistik)</small>
                </span>
                <span>
                  <b
                    className={
                      Number(selectedProjection.predicted_return_histgb) >= 0
                        ? 'positive'
                        : 'negative'
                    }
                  >
                    {formatPercent(selectedProjection.predicted_return_histgb)}
                  </b>
                  <small>
                    Boosting · {impliedPrice(selectedProjection.predicted_return_histgb)}
                  </small>
                </span>
              </div>
              {keyProjections
                .filter(
                  (row) =>
                    Number(row.horizon_trading_days) !==
                    Number(selectedProjection.horizon_trading_days),
                )
                .map((row) => (
                  <div key={row.horizon_trading_days} className="horizon-row">
                    <strong>{row.horizon_trading_days}H</strong>
                    <span>
                      <b className={Number(row.predicted_return) >= 0 ? 'positive' : 'negative'}>
                        {formatPercent(row.predicted_return)}
                      </b>
                      <small>Regresi · {impliedPrice(row.predicted_return)}</small>
                    </span>
                    <span>
                      <b>{formatPercent(row.probability_up, 1)}</b>
                      <small>Peluang naik</small>
                    </span>
                    <span>
                      <b
                        className={
                          Number(row.predicted_return_histgb) >= 0 ? 'positive' : 'negative'
                        }
                      >
                        {formatPercent(row.predicted_return_histgb)}
                      </b>
                      <small>Boosting · {impliedPrice(row.predicted_return_histgb)}</small>
                    </span>
                  </div>
                ))}
            </div>
          )}

          {!tickerPredictions.length && (
            <div className="state-box">Belum ada prediksi ticker ini pada snapshot.</div>
          )}

          <div className="implied-note">
            <Info size={14} className="footnote-icon" />
            <span>
              Estimasi harga = adjusted close × (1 + return). Nilai ini adalah hasil model, bukan
              target transaksi.
            </span>
          </div>
        </article>
      </section>

      {tickerPredictions.length > 0 && (
        <section className="content-section performance-page-section" style={{ marginTop: 16 }}>
          <div className="section-head">
            <div>
              <p className="eyebrow">PROYEKSI LENGKAP</p>
              <h2>
                <strong>Semua Horizon (1H–20H)</strong>
              </h2>
            </div>
            <div className="filter-group model-choices" role="group" aria-label="Filter model">
              {[
                { id: 'ALL', label: 'Semua' },
                { id: 'linear', label: 'Regresi' },
                { id: 'boosting', label: 'Boosting' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={tableModel === m.id}
                  className={tableModel === m.id ? 'filter-choice chosen' : 'filter-choice'}
                  onClick={() => setTableModel(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Horizon</th>
                  {tableModel !== 'boosting' && (
                    <>
                      <th className="number-cell">Return Regresi</th>
                      <th className="number-cell">Peluang Naik (Logistik)</th>
                      <th className="number-cell">Est. Harga (Regresi)</th>
                    </>
                  )}
                  {tableModel !== 'linear' && (
                    <>
                      <th className="number-cell">Return Boosting</th>
                      <th className="number-cell">Peluang Naik (Boosting)</th>
                      <th className="number-cell">Est. Harga (Boosting)</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {tickerPredictions.map((row) => (
                  <tr key={row.horizon_trading_days}>
                    <td>
                      <strong>{row.horizon_trading_days}H</strong>
                    </td>
                    {tableModel !== 'boosting' && (
                      <>
                        <td
                          className={`number-cell ${
                            Number(row.predicted_return) >= 0 ? 'positive' : 'negative'
                          }`}
                        >
                          {formatPercent(row.predicted_return)}
                        </td>
                        <td className="number-cell">{formatPercent(row.probability_up, 1)}</td>
                        <td className="number-cell">{impliedPrice(row.predicted_return)}</td>
                      </>
                    )}
                    {tableModel !== 'linear' && (
                      <>
                        <td
                          className={`number-cell ${
                            Number(row.predicted_return_histgb) >= 0 ? 'positive' : 'negative'
                          }`}
                        >
                          {formatPercent(row.predicted_return_histgb)}
                        </td>
                        <td className="number-cell">
                          {Number.isFinite(Number(row.probability_up_histgb))
                            ? formatPercent(row.probability_up_histgb, 1)
                            : '—'}
                        </td>
                        <td className="number-cell">
                          {impliedPrice(row.predicted_return_histgb)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="stock-detail-foot">
        <span>Data terakhir: {formatDate(snapshot?.as_of)}</span>
        <span>Hasil model bukan rekomendasi investasi.</span>
        <Link href="/model-performance/">
          Evaluasi model <ArrowUpRight size={14} />
        </Link>
      </section>
    </div>
  )
}
