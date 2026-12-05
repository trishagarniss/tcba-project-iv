'use client'

import { useMemo, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { market, formatDate, formatPrice, formatCompactVolume, sectorLabel, tickerSlug } from '../../lib/market-data'

export default function HistoryPage() {
  const [query, setQuery] = useState('')
  const [date, setDate] = useState('')
  const companies = useMemo(() => new Map((market.tickers || []).map((row) => [row.ticker, row])), [])
  const rows = useMemo(() => [...(market.prices || [])].filter(row => (!date || row.date === date) && (!query || row.ticker.toLowerCase().includes(query.toLowerCase()) || (companies.get(row.ticker)?.company || '').toLowerCase().includes(query.toLowerCase()))).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 250), [companies, date, query])
  function exportCsv() { const csv = [['date','ticker','open','high','low','close','adj_close','volume'], ...rows.map(r => [r.date,r.ticker,r.open,r.high,r.low,r.close,r.adj_close,r.volume])].map(line => line.map(v => `"${String(v ?? '').replaceAll('"','""')}"`).join(',')).join('\n'); const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})); const a=document.createElement('a'); a.href=url; a.download='lensaham-historical-data.csv'; a.click(); URL.revokeObjectURL(url) }
  return <div className="page-wrap page-wrap-wide">
    <div className="page-date">DATA PASAR <span className="date-divider"/> RIWAYAT HARGA</div>
    <section className="simple-heading"><p className="eyebrow">ARSIP PASAR</p><h1>Data historis</h1><p>Catatan harga yang tersedia pada snapshot proyek. Rentang tanggal mengikuti data sumber.</p></section>
    <section className="content-section performance-page-section"><div className="section-head"><div><h2>Riwayat perdagangan</h2><p className="small-meta">Menampilkan hingga 250 catatan terbaru · {rows.length} hasil</p></div><button className="export-link" type="button" onClick={exportCsv} disabled={!rows.length}><Download size={15}/> Ekspor CSV</button></div><div className="history-controls"><label className="search-box"><Search size={16}/><input aria-label="Cari ticker atau emiten" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari ticker atau nama emiten"/></label><label className="history-date">Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div><div className="table-scroll"><table className="data-table"><thead><tr><th>Tanggal</th><th>Emiten</th><th>Sektor</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>Volume</th></tr></thead><tbody>{rows.map((r, i) => <tr key={`${r.ticker}-${r.date}-${i}`}><td>{formatDate(r.date)}</td><td><a className="history-company" href={`/stocks/${tickerSlug(r.ticker)}/`}><strong>{tickerSlug(r.ticker)}</strong><small>{companies.get(r.ticker)?.company || r.ticker}</small></a></td><td>{sectorLabel(companies.get(r.ticker)?.sector)}</td><td className="number-cell">{formatPrice(r.open)}</td><td className="number-cell">{formatPrice(r.high)}</td><td className="number-cell">{formatPrice(r.low)}</td><td className="number-cell">{formatPrice(r.close)}</td><td className="number-cell">{formatCompactVolume(r.volume)}</td></tr>)}</tbody></table></div>{rows.length === 0 && <p className="state-box">Tidak ada data yang cocok dengan filter.</p>}</section>
  </div>
}
