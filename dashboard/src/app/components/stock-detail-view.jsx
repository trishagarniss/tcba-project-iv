'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, Info } from 'lucide-react'
import PriceChart from './price-chart'
import { formatDate, formatPercent, formatPrice, sectorLabel } from '../../lib/format'

export default function StockDetailView({ ticker, initialSnapshot }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot)
  const [selectedHorizon, setSelectedHorizon] = useState(5)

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
    () => (snapshot?.prices || []).filter((item) => item.ticker === fullTicker).slice(-90),
    [snapshot, fullTicker],
  )

  const last = points.at(-1)
  const prior = points.at(-2)
  const change =
    last && prior && Number(prior.adj_close) ? Number(last.adj_close) / Number(prior.adj_close) - 1 : null

  const tickerPredictions = useMemo(
    () =>
      (snapshot?.predictions || [])
        .filter((row) => row.ticker === fullTicker)
        .sort((a, b) => Number(a.horizon_trading_days) - Number(b.horizon_trading_days)),
    [snapshot, fullTicker],
  )

  const keyProjections = useMemo(() => {
    const horizons = [1, 5, 10, 20]
    const matched = horizons
      .map((h) => tickerPredictions.find((row) => Number(row.horizon_trading_days) === h))
      .filter(Boolean)
    return matched.length ? matched : tickerPredictions.slice(0, 4)
  }, [tickerPredictions])

  const selectedProjection = useMemo(
    () => tickerPredictions.find((row) => Number(row.horizon_trading_days) === selectedHorizon) || keyProjections[0],
    [tickerPredictions, selectedHorizon, keyProjections],
  )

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
            {company ? sectorLabel(company.sector) : '—'} <span> / </span> {company?.sector_code || 'IDX'}
          </p>
          <h1>{ticker}</h1>
          <p>
            {company?.company || fullTicker} <span className="ticker-suffix">· {fullTicker}</span>
          </p>
        </div>
        <div className="stock-current">
          <span>ADJ. CLOSE TERAKHIR</span>
          <strong>{last ? formatPrice(last.adj_close) : '—'}</strong>
          <small>{formatDate(last?.date)}</small>
          {change !== null && (
            <b className={change >= 0 ? 'positive' : 'negative'}>{formatPercent(change)} sesi terakhir</b>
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
                  : Number(value).toLocaleString('id-ID')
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
              <h2>Adjusted close</h2>
            </div>
            <span className="small-meta">{points.length} catatan · data harian</span>
          </div>
          {points.length ? (
            <PriceChart points={points} label="Adjusted close" />
          ) : (
            <div className="state-box">Data harga ticker belum tersedia pada snapshot.</div>
          )}
        </article>

        <article className="content-section stock-projection-section">
          <div className="section-head">
            <div>
              <p className="eyebrow">HASIL INFERENSI</p>
              <h2>Estimasi per horizon</h2>
            </div>
            {tickerPredictions.length > 0 && (
              <label className="filter-group" aria-label="Pilih horizon">
                <select
                  value={selectedHorizon}
                  onChange={(event) => setSelectedHorizon(Number(event.target.value))}
                >
                  {tickerPredictions.map((row) => (
                    <option key={row.horizon_trading_days} value={Number(row.horizon_trading_days)}>
                      {row.horizon_trading_days}H
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <p className="stock-panel-copy">Return kumulatif model pada akhir sesi yang dipilih.</p>

          {selectedProjection && (
            <div className="horizon-list">
              <div className="horizon-row">
                <strong>{selectedProjection.horizon_trading_days}H</strong>
                <span>
                  <b className={Number(selectedProjection.predicted_return) >= 0 ? 'positive' : 'negative'}>
                    {formatPercent(selectedProjection.predicted_return)}
                  </b>
                  <small>Regresi · return</small>
                </span>
                <span>
                  <b>{formatPercent(selectedProjection.probability_up, 1)}</b>
                  <small>Peluang naik</small>
                </span>
                <span>
                  <b className={Number(selectedProjection.predicted_return_histgb) >= 0 ? 'positive' : 'negative'}>
                    {formatPercent(selectedProjection.predicted_return_histgb)}
                  </b>
                  <small>Boosting · return</small>
                </span>
              </div>
              {keyProjections
                .filter((row) => Number(row.horizon_trading_days) !== Number(selectedProjection.horizon_trading_days))
                .map((row) => (
                  <div key={row.horizon_trading_days} className="horizon-row">
                    <strong>{row.horizon_trading_days}H</strong>
                    <span>
                      <b className={Number(row.predicted_return) >= 0 ? 'positive' : 'negative'}>
                        {formatPercent(row.predicted_return)}
                      </b>
                      <small>Regresi · return</small>
                    </span>
                    <span>
                      <b>{formatPercent(row.probability_up, 1)}</b>
                      <small>Peluang naik</small>
                    </span>
                    <span>
                      <b className={Number(row.predicted_return_histgb) >= 0 ? 'positive' : 'negative'}>
                        {formatPercent(row.predicted_return_histgb)}
                      </b>
                      <small>Boosting · return</small>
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
            <span>Estimasi harga = adjusted close × (1 + return). Nilai ini adalah hasil model, bukan target transaksi.</span>
          </div>
        </article>
      </section>

      <section className="stock-detail-foot">
        <span>Snapshot prediksi: {formatDate(snapshot?.as_of)}</span>
        <span>Hasil model bukan rekomendasi investasi.</span>
        <Link href="/methodology/">
          Tentang model <ArrowUpRight size={14} />
        </Link>
      </section>
    </div>
  )
}