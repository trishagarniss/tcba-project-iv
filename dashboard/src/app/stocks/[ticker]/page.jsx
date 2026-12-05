import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, ArrowUpRight, CircleHelp } from 'lucide-react'
import PriceChart from '../../components/price-chart'
import { formatDate, formatPercent, formatPrice, market, sectorLabel, tickerSlug } from '../../../lib/market-data'

export function generateStaticParams() {
  return market.tickers.map((item) => ({ ticker: tickerSlug(item.ticker) }))
}

export async function generateMetadata({ params }) {
  const { ticker } = await params
  const company = market.tickers.find((item) => tickerSlug(item.ticker).toUpperCase() === ticker.toUpperCase())
  return { title: company ? `${ticker} | LenSaham` : 'Saham | LenSaham' }
}

export default async function StockDetailPage({ params }) {
  const { ticker } = await params
  const fullTicker = `${ticker.toUpperCase()}.JK`
  const company = market.tickers.find((item) => item.ticker === fullTicker)
  if (!company) notFound()
  const points = market.prices.filter((item) => item.ticker === fullTicker).slice(-90)
  const last = points.at(-1)
  const prior = points.at(-2)
  const change = last && prior && Number(prior.adj_close) ? Number(last.adj_close) / Number(prior.adj_close) - 1 : null
  const projections = [3, 5, 7].map((horizon) => market.predictions.find((row) => row.ticker === fullTicker && Number(row.horizon_trading_days) === horizon)).filter(Boolean)
  return (
    <div className="page-wrap page-wrap-wide">
      <div className="page-date"><Link href="/stocks/" className="back-link"><ArrowLeft size={14}/> Daftar saham</Link><span className="date-divider"/>PROFIL TICKER</div>
      <section className="stock-profile-heading"><div className="stock-monogram">{ticker.slice(0, 2)}</div><div className="stock-profile-name"><p className="eyebrow">{sectorLabel(company.sector)} <span> / </span> {company.sector_code}</p><h1>{ticker}</h1><p>{company.company} <span className="ticker-suffix">· {fullTicker}</span></p></div><div className="stock-current"><span>ADJ. CLOSE TERAKHIR</span><strong>{last ? formatPrice(last.adj_close) : '—'}</strong><small>{formatDate(last?.date)}</small>{change !== null && <b className={change >= 0 ? 'positive' : 'negative'}>{formatPercent(change)} sesi terakhir</b>}</div></section>

      <section className="stock-ohlcv-grid" aria-label="Ringkasan harga terakhir">{[['Open',last?.open],['High',last?.high],['Low',last?.low],['Close',last?.close],['Volume',last?.volume]].map(([label,value])=><article className="stock-ohlcv-card" key={label}><span>{label}</span><strong>{label==='Volume' ? (value == null ? '—' : Number(value).toLocaleString('id-ID')) : value == null ? '—' : formatPrice(value)}</strong></article>)}</section>

      <section className="stock-detail-grid">
        <article className="content-section stock-chart-section"><div className="section-head"><div><p className="eyebrow">HARGA HISTORIS</p><h2>Adjusted close</h2></div><span className="small-meta">{points.length} catatan · data harian</span></div>{points.length ? <PriceChart points={points} label="Adjusted close"/> : <div className="state-box">Data harga ticker belum tersedia pada snapshot.</div>}</article>
        <article className="content-section stock-projection-section"><p className="eyebrow">HASIL INFERENSI</p><h2>Estimasi per horizon</h2><p className="stock-panel-copy">Return kumulatif model pada akhir sesi yang dipilih.</p><div className="horizon-list">{projections.map((row) => <div key={row.horizon_trading_days} className="horizon-row"><strong>{row.horizon_trading_days}<small> hari</small></strong><span><b className={Number(row.predicted_return) >= 0 ? 'positive' : 'negative'}>{formatPercent(row.predicted_return)}</b><small>Regresi · return</small></span><span><b>{formatPercent(row.probability_up, 1)}</b><small>Peluang naik</small></span><span><b className={Number(row.predicted_return_histgb) >= 0 ? 'positive' : 'negative'}>{formatPercent(row.predicted_return_histgb)}</b><small>Boosting · return</small></span></div>)}</div>{!projections.length && <div className="state-box">Belum ada prediksi ticker ini pada snapshot.</div>}<div className="implied-note"><CircleHelp size={14}/> Estimasi harga = adjusted close × (1 + return). Nilai ini adalah hasil model, bukan target transaksi.</div></article>
      </section>

      <section className="stock-detail-foot"><span>Snapshot prediksi: {formatDate(market.as_of)}</span><span>Hasil model bukan rekomendasi investasi.</span><Link href="/methodology/">Tentang model <ArrowUpRight size={14}/></Link></section>
    </div>
  )
}
