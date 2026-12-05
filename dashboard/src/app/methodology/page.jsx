import Link from 'next/link'
import { ArrowRight, Database, Layers3, Split, Target } from 'lucide-react'
import { market, sectors } from '../../lib/market-data'

export const metadata = { title: 'Metodologi | AruSaham' }

const featureGroups = [
  { title: 'Perubahan harga', fields: 'return_1d · return_5d · return_20d' },
  { title: 'Rentang dan gap', fields: 'gap_pct · range_pct' },
  { title: 'Volatilitas', fields: 'volatility_5d · volatility_20d' },
  { title: 'Aktivitas perdagangan', fields: 'volume_ratio_20d' },
]

export default function MethodologyPage() {
  return (
    <div className="page-wrap page-wrap-wide">
      <div className="page-date">CATATAN RISET <span className="date-divider"/> METODOLOGI</div>
      <section className="simple-heading"><p className="eyebrow">04 / DARI DATA KE ESTIMASI</p><h1>Bagaimana angka dibuat.</h1><p>Jejak ringkas dari harga historis hingga evaluasi—agar estimasi dapat dibaca dengan konteksnya.</p></section>

      <section className="method-steps">
        <article><span className="step-no">01</span><Database size={19}/><h2>Data harian</h2><p>{market.tickers.length} saham IDX · OHLCV dari sumber historis · interval satu sesi perdagangan.</p></article>
        <article><span className="step-no">02</span><Layers3 size={19}/><h2>Fitur</h2><p>Perubahan harga, gap, rentang, volatilitas, dan volume relatif; hanya memakai data saat ini dan masa lalu.</p></article>
        <article><span className="step-no">03</span><Target size={19}/><h2>Target</h2><p>Return kumulatif dan arah harga pada akhir 3, 5, atau 7 sesi bursa.</p></article>
        <article><span className="step-no">04</span><Split size={19}/><h2>Evaluasi</h2><p>Pemisahan kronologis dengan jeda label agar data masa depan tidak masuk ke training.</p></article>
      </section>

      <div className="method-columns">
        <section className="content-section"><p className="eyebrow">DELAPAN FITUR</p><h2>Informasi yang masuk ke model</h2><div className="feature-list">{featureGroups.map((item) => <div key={item.title}><strong>{item.title}</strong><code>{item.fields}</code></div>)}</div><p className="method-footnote">Harga yang digunakan untuk target adalah adjusted close. Baris yang tidak valid dan duplikat dibuang; harga tidak diinterpolasi.</p></section>
        <section className="content-section"><p className="eyebrow">MODEL KANDIDAT</p><h2>Dua pasang untuk dibandingkan</h2><div className="model-pair"><span className="pair-index">A</span><div><strong>Linear Regression</strong><p>Estimasi besar return.</p><strong>Logistic Regression</strong><p>Estimasi peluang arah naik.</p></div><span className="pair-role">Baseline</span></div><div className="model-pair"><span className="pair-index">B</span><div><strong>HistGradientBoosting</strong><p>Regressor untuk return, classifier untuk arah.</p></div><span className="pair-role">Pembanding</span></div><p className="method-footnote">Satu pasang dipilih sebagai model utama setelah hasil time-based holdout dibandingkan. Boosting tetap jadi kandidat sampai menang konsisten.</p></section>
      </div>

      <section className="sector-method"><div><p className="eyebrow">CAKUPAN</p><h2>Model dilatih per sektor dan horizon</h2></div><div className="sector-method-list">{sectors.map((sector) => <span key={sector.id}>{sector.label}</span>)}</div></section>
      <section className="method-caveat"><strong>Batas penggunaan</strong><p>Harga dan return tidak pasti. Prediksi proyek ini adalah hasil riset, bukan saran membeli atau menjual saham.</p><Link href="/monitoring/">Lihat pemantauan data <ArrowRight size={14}/></Link></section>
    </div>
  )
}
