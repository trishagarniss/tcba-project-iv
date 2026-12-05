import Link from 'next/link'
import { market, formatPrice, formatPercent, sectorLabel, tickerSlug } from '../../lib/market-data'
import { getLatestMarketRows } from '../../lib/market-data'

export const metadata = { title: 'Stock Analysis | LenSaham' }

export default function StocksPage() {
  const rows = getLatestMarketRows(market).sort((a,b) => (b.dailyChange ?? -Infinity) - (a.dailyChange ?? -Infinity))
  return <div className="page-wrap page-wrap-wide">
    <div className="page-date">LENSAHAM <span className="date-divider"/> RISET EMITEN</div>
    <section className="simple-heading"><p className="eyebrow">STOCK ANALYSIS</p><h1>Analisis saham</h1><p>Pilih emiten untuk melihat riwayat harga, ringkasan OHLCV, dan estimasi model menurut horizon bursa.</p></section>
    <section className="kpi-grid kpi-grid-3 prediction-summary"><article className="kpi-card"><span>Saham dipantau</span><strong>{rows.length}</strong><small>emiten pada snapshot</small></article><article className="kpi-card"><span>Menguat</span><strong>{rows.filter(x => x.dailyChange > 0).length}</strong><small>perubahan positif sesi terakhir</small></article><article className="kpi-card"><span>Melemah</span><strong>{rows.filter(x => x.dailyChange < 0).length}</strong><small>perubahan negatif sesi terakhir</small></article></section>
    <section className="content-section performance-page-section"><div className="section-head"><div><p className="eyebrow">UNIVERSE SAHAM</p><h2>Daftar emiten</h2></div><span className="small-meta">Pilih baris untuk membuka analisis ticker</span></div><div className="table-scroll"><table className="data-table"><thead><tr><th>Ticker</th><th>Perusahaan</th><th>Sektor</th><th>Harga terakhir</th><th>Perubahan harian</th><th></th></tr></thead><tbody>{rows.map(row => <tr key={row.ticker}><td><strong>{tickerSlug(row.ticker)}</strong></td><td>{row.company}</td><td>{sectorLabel(row.sector)}</td><td className="number-cell">{formatPrice(row.close)}</td><td className={`number-cell ${row.dailyChange >= 0 ? 'positive' : 'negative'}`}>{row.dailyChange == null ? '—' : formatPercent(row.dailyChange)}</td><td><Link className="text-action-link" href={`/stocks/${tickerSlug(row.ticker)}/`}>Lihat analisis →</Link></td></tr>)}</tbody></table></div></section>
  </div>
}
