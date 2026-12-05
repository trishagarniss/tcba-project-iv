'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, Search } from 'lucide-react'
import { DirectionBadge, EmptyState, ErrorBanner, SkeletonCards } from '../components/ui-states'
import { useSettings } from '../components/settings-context'
import {
  formatCompactVolume,
  formatDate,
  formatPercent,
  formatPrice,
  getLatestMarketRows,
  sectorLabel,
  sectors,
  tickerSlug,
} from '../../lib/market-data'
import { useMarketData } from '../../lib/use-market-data'

export default function MarketDataPage() {
  const { data, loading, error, retry } = useMarketData()
  const { settings } = useSettings()

  const [query, setQuery] = useState('')
  const [sector, setSector] = useState('')
  const [sortBy, setSortBy] = useState('dailyChange')
  const [sortDir, setSortDir] = useState('desc')
  const [page, setPage] = useState(1)
  const pageSize = 10

  const allRows = useMemo(() => (data ? getLatestMarketRows(data) : []), [data])

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = allRows
      .filter((row) => !sector || row.sector === sector)
      .filter(
        (row) =>
          !q ||
          row.ticker.toLowerCase().includes(q) ||
          tickerSlug(row.ticker).toLowerCase().includes(q) ||
          row.company.toLowerCase().includes(q)
      )

    return [...rows].sort((a, b) => {
      const mul = sortDir === 'desc' ? -1 : 1
      if (sortBy === 'ticker') return a.ticker.localeCompare(b.ticker) * mul
      return ((Number(a[sortBy]) || 0) - (Number(b[sortBy]) || 0)) * mul
    })
  }, [allRows, query, sector, sortBy, sortDir])

  const summary = useMemo(() => {
    const totalVolume = filteredRows.reduce((sum, row) => sum + (Number(row.volume) || 0), 0)
    const validChanges = filteredRows.filter((row) => row.dailyChange !== null)
    const avgChange =
      validChanges.length > 0
        ? validChanges.reduce((sum, row) => sum + row.dailyChange, 0) / validChanges.length
        : 0
    const advancers = validChanges.filter((row) => row.dailyChange > 0).length
    return { totalVolume, avgChange, advancers, count: filteredRows.length }
  }, [filteredRows])
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function toggleSort(column) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortBy(column)
      setSortDir('desc')
    }
  }

  return (
    <div className="page-stack">
      <div className="page-top">
        <div>
          <h1>Data Pasar</h1>
          <p className="page-subtitle">
            Informasi harga OHLCV dan volume perdagangan sesi {formatDate(data?.as_of, settings.timezone)} untuk {allRows.length} saham BEI.
          </p>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={retry} />}

      {loading && !data ? (
        <SkeletonCards count={3} />
      ) : (
        <section className="kpi-grid-3">
          <article className="card kpi-card">
            <span className="card-label">Emiten Ditampilkan</span>
            <div className="kpi-value">{summary.count}</div>
            <div className="kpi-meta">Dari {allRows.length} saham terpantau</div>
          </article>
          <article className="card kpi-card">
            <span className="card-label">Rata-Rata Perubahan Harian</span>
            <div className={`kpi-value ${summary.avgChange >= 0 ? 'text-positive' : 'text-negative'}`}>
              {formatPercent(summary.avgChange, 2, settings.numberFormat)}
            </div>
            <div className="kpi-meta">{summary.advancers} saham menguat hari ini</div>
          </article>
          <article className="card kpi-card">
            <span className="card-label">Total Volume Perdagangan</span>
            <div className="kpi-value">{formatCompactVolume(summary.totalVolume, settings.numberFormat)}</div>
            <div className="kpi-meta">Akumulasi sesi terakhir</div>
          </article>
        </section>
      )}

      <section className="card">
        <div className="filter-toolbar" style={{ marginBottom: 14 }}>
          <div className="filter-left">
            <label className="inline-input-box">
              <Search size={15} strokeWidth={1.8} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari ticker atau nama emiten…"
                aria-label="Cari saham di data pasar"
              />
            </label>
          </div>
          <span className="card-sub tabular">{filteredRows.length} saham</span>
        </div>

        <div className="sector-pills" role="group" aria-label="Filter sektor" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={!sector ? 'pill-btn active' : 'pill-btn'}
            onClick={() => setSector('')}
          >
            Semua ({allRows.length})
          </button>
          {sectors.map((item) => {
            const count = allRows.filter((row) => row.sector === item.id).length
            return (
              <button
                key={item.id}
                type="button"
                className={sector === item.id ? 'pill-btn active' : 'pill-btn'}
                onClick={() => setSector(item.id)}
              >
                {item.label} ({count})
              </button>
            )
          })}
        </div>

        {!filteredRows.length ? (
          <EmptyState
            title="Tidak ada saham ditemukan"
            description="Coba bersihkan kata kunci pencarian atau pilih sektor lain."
          />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>
                    <button type="button" className="sort-btn" onClick={() => toggleSort('ticker')}>
                      Saham
                      {sortBy === 'ticker' && (sortDir === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
                    </button>
                  </th>
                  <th>Sektor</th>
                  <th>
                    <button type="button" className="sort-btn" onClick={() => toggleSort('close')}>
                      Harga Terakhir
                      {sortBy === 'close' && (sortDir === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
                    </button>
                  </th>
                  <th>Open</th>
                  <th>High</th>
                  <th>Low</th>
                  <th>
                    <button type="button" className="sort-btn" onClick={() => toggleSort('volume')}>
                      Volume
                      {sortBy === 'volume' && (sortDir === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
                    </button>
                  </th>
                  <th>
                    <button type="button" className="sort-btn" onClick={() => toggleSort('dailyChange')}>
                      Perubahan harian
                      {sortBy === 'dailyChange' && (sortDir === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.ticker}>
                    <td>
                      <Link href={`/stocks/${tickerSlug(row.ticker)}/`} className="ticker-cell">
                        <span className="ticker-badge">{tickerSlug(row.ticker).slice(0, 2)}</span>
                        <span>
                          <strong>{tickerSlug(row.ticker)}</strong>
                          <small>{row.company}</small>
                        </span>
                      </Link>
                    </td>
                    <td>{sectorLabel(row.sector)}</td>
                    <td className="tabular">
                      <strong>{formatPrice(row.close, settings.numberFormat)}</strong>
                    </td>
                    <td className="tabular">{formatPrice(row.open, settings.numberFormat)}</td>
                    <td className="tabular">{formatPrice(row.high, settings.numberFormat)}</td>
                    <td className="tabular">{formatPrice(row.low, settings.numberFormat)}</td>
                    <td className="tabular">{formatCompactVolume(row.volume, settings.numberFormat)}</td>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span
                          className={`tabular ${
                            (row.dailyChange ?? 0) >= 0 ? 'text-positive' : 'text-negative'
                          }`}
                        >
                          {row.dailyChange !== null
                            ? formatPercent(row.dailyChange, 2, settings.numberFormat)
                            : '—'}
                        </span>
                        {row.dailyChange !== null && (
                          <DirectionBadge direction={row.dailyChange >= 0 ? 'UP' : 'DOWN_OR_FLAT'} />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="pagination-bar">
          <span>{filteredRows.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filteredRows.length)} dari ${filteredRows.length} saham` : '0 saham'}</span>
          <div className="pagination-actions">
            <button type="button" className="pill-btn" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage <= 1}>Sebelumnya</button>
            <span>Halaman {currentPage} / {pageCount}</span>
            <button type="button" className="pill-btn" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={currentPage >= pageCount}>Berikutnya</button>
          </div>
        </div>
      </section>
    </div>
  )
}
