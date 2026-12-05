'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Activity, AlertTriangle, BarChart3, Clock3, Menu, Search, X } from 'lucide-react'
import { formatDate, isSnapshotStale, sectorLabel, tickerSlug } from '../../lib/format'
import { useMarketData } from '../../lib/use-market-data'
import { useSettings } from './settings-context'

export default function AppHeader({ onOpenDrawer }) {
  const router = useRouter()
  const { data, sourceMode } = useMarketData()
  const { settings } = useSettings()

  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const searchRef = useRef(null)

  const matches = useMemo(() => {
    const list = data?.tickers || []
    const q = query.trim().toLowerCase()
    if (!q) return list.slice(0, 6)
    return list
      .filter(
        (item) =>
          item.ticker.toLowerCase().includes(q) ||
          tickerSlug(item.ticker).toLowerCase().includes(q) ||
          item.company.toLowerCase().includes(q) ||
          sectorLabel(item.sector).toLowerCase().includes(q)
      )
      .slice(0, 8)
  }, [data?.tickers, query])

  useEffect(() => {
    function handleClickOutside(event) {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function navigateToStock(ticker) {
    setOpen(false)
    setQuery('')
    router.push(`/stocks/${tickerSlug(ticker)}/`)
  }

  function handleKeyDown(event) {
    if (!open && (event.key === 'ArrowDown' || event.key === 'Enter')) {
      setOpen(true)
      return
    }
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) => Math.min(matches.length - 1, prev + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) => Math.max(0, prev - 1))
    } else if (event.key === 'Enter' && matches[activeIndex]) {
      event.preventDefault()
      navigateToStock(matches[activeIndex].ticker)
    }
  }

  const stale = isSnapshotStale(data?.as_of)

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onOpenDrawer}
          aria-label="Buka menu navigasi"
        >
          <Menu size={20} strokeWidth={1.8} />
        </button>

        <Link href="/" className="brand-link" aria-label="LenSaham — Ringkasan Pasar">
          <span className="brand-mark" aria-hidden="true">
            <BarChart3 size={18} strokeWidth={2} />
          </span>
          <span className="brand-text">
            <strong>LenSaham</strong>
            <small>Analitik Saham BEI</small>
          </span>
        </Link>
      </div>

      <div className="header-right">
        <div className="global-search" ref={searchRef}>
          <Search size={16} strokeWidth={1.8} className="global-search-icon" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onFocus={() => {
              setOpen(true)
              setActiveIndex(0)
            }}
            onChange={(e) => {
              setQuery(e.target.value)
              setOpen(true)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Cari saham (mis. BBCA, BBRI)…"
            aria-label="Pencarian saham global"
            aria-expanded={open}
            role="combobox"
            aria-controls="global-stock-results"
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              onClick={() => {
                setQuery('')
                setActiveIndex(0)
              }}
              aria-label="Bersihkan pencarian"
            >
              <X size={14} strokeWidth={1.8} />
            </button>
          )}

          {open && (
            <div id="global-stock-results" className="search-dropdown" role="listbox">
              {matches.length > 0 ? (
                matches.map((item, idx) => (
                  <button
                    key={item.ticker}
                    type="button"
                    role="option"
                    aria-selected={idx === activeIndex}
                    className={idx === activeIndex ? 'search-option active' : 'search-option'}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => navigateToStock(item.ticker)}
                  >
                    <span className="search-option-ticker">{tickerSlug(item.ticker)}</span>
                    <span className="search-option-name">{item.company}</span>
                    <span className="search-option-sector">{sectorLabel(item.sector)}</span>
                  </button>
                ))
              ) : (
                <div className="search-empty">Tidak ada emiten yang cocok dengan &ldquo;{query}&rdquo;.</div>
              )}
            </div>
          )}
        </div>

        <div className="header-badges">
          <span
            className={`status-pill ${sourceMode === 'api' ? 'is-api' : 'is-snapshot'}`}
            title={
              sourceMode === 'api'
                ? 'Terhubung ke endpoint Azure Gold API'
                : 'Membaca snapshot data lokal (belum terhubung ke endpoint live)'
            }
          >
            <Activity size={13} strokeWidth={2} aria-hidden="true" />
            <span>{sourceMode === 'api' ? 'Azure Gold API' : 'Snapshot Lokal'}</span>
          </span>

          <span className="timestamp-pill" title="Tanggal data pasar dan inferensi terbaru">
            {stale ? (
              <AlertTriangle size={13} strokeWidth={2} className="stale-icon" aria-hidden="true" />
            ) : (
              <Clock3 size={13} strokeWidth={1.8} aria-hidden="true" />
            )}
            <span>Data: {formatDate(data?.as_of, settings.timezone)}</span>
          </span>
        </div>
      </div>
    </header>
  )
}
