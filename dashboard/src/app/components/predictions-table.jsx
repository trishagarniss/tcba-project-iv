'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { formatPercent, formatPrice, sectorLabel, sectors, tickerSlug } from '../../lib/format'

const PAGE_SIZE = 10

export default function PredictionsTable() {
  const [snapshot, setSnapshot] = useState(null)
  const [horizon, setHorizon] = useState(5)
  const [sector, setSector] = useState('')
  const [model, setModel] = useState('baseline')
  const [query, setQuery] = useState('')
  const [sortDirection, setSortDirection] = useState('desc')
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const endpoint = process.env.NEXT_PUBLIC_DASHBOARD_API_URL || '/market-snapshot.json'
    fetch(endpoint, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error(`Sumber data merespons ${response.status}`)
        return response.json()
      })
      .then((data) => {
        if (!cancelled) setSnapshot(data)
      })
      .catch((reason) => {
        if (!cancelled) setError(reason.message || 'Data tidak dapat dimuat.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const companies = useMemo(() => new Map((snapshot?.tickers || []).map((item) => [item.ticker, item])), [snapshot])
  const prices = useMemo(() => {
    const index = new Map()
    for (const point of snapshot?.prices || []) index.set(point.ticker, point)
    return index
  }, [snapshot])

  const rows = useMemo(() => {
    const mapped = (snapshot?.predictions || [])
      .filter((row) => Number(row.horizon_trading_days) === horizon)
      .filter((row) => !sector || row.sector === sector)
      .map((row) => {
        const company = companies.get(row.ticker)
        const rawValue = model === 'boosting' ? row.predicted_return_histgb : row.predicted_return
        const rawProbability = model === 'boosting' ? row.probability_up_histgb : row.probability_up
        const rawDirection = model === 'boosting' ? row.predicted_direction_histgb : row.predicted_direction
        const prediction = {
          value: rawValue === null || rawValue === undefined || rawValue === '' ? null : Number(rawValue),
          probability:
            rawProbability === null || rawProbability === undefined || rawProbability === ''
              ? null
              : Number(rawProbability),
          direction: rawDirection || null,
        }
        const price = prices.get(row.ticker)?.adj_close ?? prices.get(row.ticker)?.close
        return {
          ...row,
          company: company?.company || row.ticker,
          sectorName: sectorLabel(row.sector),
          prediction,
          price,
        }
      })
      .filter((row) => Number.isFinite(row.prediction.value))
      .filter(
        (row) =>
          !query ||
          row.ticker.toLowerCase().includes(query.toLowerCase()) ||
          row.company.toLowerCase().includes(query.toLowerCase()),
      )
    return mapped.sort((a, b) => (a.prediction.value - b.prediction.value) * (sortDirection === 'desc' ? -1 : 1))
  }, [companies, horizon, model, query, sector, snapshot, sortDirection, prices])

  useEffect(() => {
    setPage(1)
  }, [horizon, sector, model, query, sortDirection])

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginatedRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const bullish = rows.filter((row) => row.prediction.direction === 'UP').length
  const bearish = rows.filter((row) => row.prediction.direction === 'DOWN_OR_FLAT').length
  const neutral = rows.length - bullish - bearish

  function exportRows() {
    const values = [
      ['ticker', 'company', 'sector', 'horizon_trading_days', 'adj_close', 'predicted_return', 'probability_up', 'direction'],
      ...rows.map((row) => [
        row.ticker,
        row.company,
        row.sector,
        horizon,
        row.price,
        row.prediction.value,
        row.prediction.probability,
        row.prediction.direction,
      ]),
    ]
    const csv = values
      .map((line) => line.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','))
      .join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `proyeksi-${horizon}h.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <section className="kpi-grid kpi-grid-3 prediction-summary" aria-label="Ringkasan prediksi">
        <article className="kpi-card">
          <span>Total inferensi</span>
          <strong>{snapshot ? rows.length : '—'}</strong>
          <small>sesuai filter aktif</small>
        </article>
        <article className="kpi-card">
          <span>Prediksi naik</span>
          <strong>{snapshot ? bullish : '—'}</strong>
          <small>{rows.length ? `${((bullish / rows.length) * 100).toFixed(1)}% dari hasil` : 'Belum tersedia'}</small>
        </article>
        <article className="kpi-card">
          <span>Turun / datar</span>
          <strong>{snapshot ? bearish : '—'}</strong>
          <small>
            {rows.length ? `${((bearish / rows.length) * 100).toFixed(1)}% dari hasil` : 'Belum tersedia'}
            {neutral ? ` · ${neutral} tanpa arah` : ''}
          </small>
        </article>
      </section>

      <section className="filter-bar" aria-label="Filter prediksi">
        <label className="filter-group" aria-label="Pilih horizon prediksi">
          <span className="filter-label">HORIZON</span>
          <select value={horizon} onChange={(event) => setHorizon(Number(event.target.value))}>
            {Array.from({ length: 20 }, (_, index) => index + 1).map((value) => (
              <option key={value} value={value}>
                {value}H
              </option>
            ))}
          </select>
        </label>
        <div className="filter-group model-choices" role="group" aria-label="Pilih kelompok model">
          <span className="filter-label">MODEL</span>
          <button
            aria-pressed={model === 'baseline'}
            className={model === 'baseline' ? 'filter-choice chosen' : 'filter-choice'}
            onClick={() => setModel('baseline')}
          >
            Regresi
          </button>
          <button
            aria-pressed={model === 'boosting'}
            className={model === 'boosting' ? 'filter-choice chosen' : 'filter-choice'}
            onClick={() => setModel('boosting')}
          >
            Boosting
          </button>
        </div>
      </section>

      <section className="universe-section">
        <div className="universe-heading">
          <div>
            <span className="eyebrow">DAFTAR PREDIKSI · {snapshot?.tickers?.length ?? '—'} EMITEN</span>
            <h2>Daftar Saham</h2>
          </div>
          <button className="export-link" onClick={exportRows} disabled={!rows.length}>
            <Download size={15} /> Unduh CSV
          </button>
        </div>

        <div className="sector-tabs" role="group" aria-label="Filter sektor">
          <button aria-pressed={!sector} className={!sector ? 'sector-tab selected' : 'sector-tab'} onClick={() => setSector('')}>
            Semua <b>{snapshot?.tickers?.length ?? '—'}</b>
          </button>
          {sectors.map((item) => (
            <button
              key={item.id}
              aria-pressed={sector === item.id}
              className={sector === item.id ? 'sector-tab selected' : 'sector-tab'}
              onClick={() => setSector(item.id)}
            >
              {item.label}
              <b>{snapshot?.tickers?.filter((ticker) => ticker.sector === item.id).length ?? '—'}</b>
            </button>
          ))}
        </div>

        <div className="table-tools">
          <label className="search-box">
            <Search size={16} />
            <input
              aria-label="Cari saham"
              placeholder="Cari ticker atau nama emiten"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <span className="result-count" aria-live="polite">
            {rows.length} hasil
          </span>
        </div>

        <div className="stock-table-wrap" role="region" aria-label="Daftar emiten; geser horizontal untuk melihat semua kolom" tabIndex={0}>
          <table className="stock-table">
            <thead>
              <tr>
                <th>Saham</th>
                <th>Sektor</th>
                <th>Adj. close</th>
                <th>
                  <button className="table-sort" onClick={() => setSortDirection(sortDirection === 'desc' ? 'asc' : 'desc')}>
                    Return estimasi {sortDirection === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />}
                  </button>
                </th>
                <th>Prob. naik</th>
                <th>Arah</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRows.map((row) => (
                <tr key={row.ticker}>
                  <td>
                    <Link className="company-cell" href={`/stocks/${tickerSlug(row.ticker)}/`}>
                      <span className="ticker-mark">{tickerSlug(row.ticker).slice(0, 2)}</span>
                      <span>
                        <strong>{tickerSlug(row.ticker)}</strong>
                        <small>{row.company}</small>
                      </span>
                    </Link>
                  </td>
                  <td>
                    <span className="sector-name">{row.sectorName}</span>
                  </td>
                  <td className="number-cell">{row.price ? formatPrice(row.price) : '—'}</td>
                  <td className={row.prediction.value >= 0 ? 'number-cell positive' : 'number-cell negative'}>
                    {formatPercent(row.prediction.value)}
                  </td>
                  <td className="number-cell">
                    {Number.isFinite(row.prediction.probability) ? formatPercent(row.prediction.probability, 1) : '—'}
                  </td>
                  <td>
                    <span
                      className={
                        row.prediction.direction === 'UP'
                          ? 'direction up'
                          : row.prediction.direction === 'DOWN_OR_FLAT'
                            ? 'direction down'
                            : 'direction'
                      }
                    >
                      {row.prediction.direction === 'UP'
                        ? 'Naik'
                        : row.prediction.direction === 'DOWN_OR_FLAT'
                          ? 'Turun / datar'
                          : 'Tidak tersedia'}
                    </span>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan="6" className="no-results" aria-live="polite">
                    {error
                      ? `Data gagal dimuat: ${error}`
                      : snapshot
                        ? 'Tidak ada emiten yang cocok. Coba ubah pencarian atau filter.'
                        : 'Memuat snapshot lokal…'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {rows.length > PAGE_SIZE && (
          <div className="table-pagination" aria-label="Navigasi halaman tabel">
            <span className="small-meta">
              Halaman {currentPage} dari {totalPages}
            </span>
            <div className="pagination-controls">
              <button
                type="button"
                className="filter-choice"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft size={14} /> Sebelumnya
              </button>
              <button
                type="button"
                className="filter-choice"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
              >
                Berikutnya <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}

        <div className="table-tail">
          <span>Snapshot {snapshot?.as_of || '—'} · Data harian</span>
          <span>Estimasi return kumulatif pada akhir horizon</span>
          <span className="mobile-table-hint">Geser tabel untuk melihat kolom lainnya →</span>
        </div>
      </section>
    </>
  )
}