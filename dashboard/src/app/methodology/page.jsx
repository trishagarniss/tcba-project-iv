import Link from 'next/link'
import { ArrowRight, Database, Info, Layers3, Split, Target } from 'lucide-react'
import { market, sectors } from '../../lib/market-data'

export const metadata = { title: 'Metodologi | LenSaham' }

const featureGroups = [
  { title: 'Perubahan harga', fields: 'return_1d · return_5d · return_20d' },
  { title: 'Rentang dan gap', fields: 'gap_pct · range_pct' },
  { title: 'Volatilitas', fields: 'volatility_5d · volatility_20d' },
  { title: 'Aktivitas perdagangan', fields: 'volume_ratio_20d' },
]

export default function MethodologyPage() {
  return (
    <div className="page-wrap page-wrap-wide methodology-page">
      <section className="simple-heading">
        <h1>Metodologi</h1>
        <p>Ringkasan alur data harian, fitur model, target estimasi, dan evaluasi berbasis waktu pada dashboard ini.</p>
      </section>

      <section className="method-steps" aria-label="Tahapan pemodelan">
        <article className="method-step-card">
          <div className="method-step-head">
            <span className="step-no">01</span>
            <Database size={18} />
          </div>
          <h2>Data harian</h2>
          <p>{market.tickers.length} saham IDX · OHLCV historis dengan interval satu sesi perdagangan.</p>
        </article>
        <article className="method-step-card">
          <div className="method-step-head">
            <span className="step-no">02</span>
            <Layers3 size={18} />
          </div>
          <h2>Fitur</h2>
          <p>Perubahan harga, gap, rentang, volatilitas, dan volume relatif; hanya memakai data saat ini dan masa lalu.</p>
        </article>
        <article className="method-step-card">
          <div className="method-step-head">
            <span className="step-no">03</span>
            <Target size={18} />
          </div>
          <h2>Target</h2>
          <p>Return kumulatif dan arah harga untuk horizon 1 sampai 20 hari bursa.</p>
        </article>
        <article className="method-step-card">
          <div className="method-step-head">
            <span className="step-no">04</span>
            <Split size={18} />
          </div>
          <h2>Evaluasi</h2>
          <p>Pemisahan kronologis dengan jeda label agar data masa depan tidak masuk ke pelatihan.</p>
        </article>
      </section>

      <div className="method-columns">
        <section className="content-section method-card">
          <p className="eyebrow">DELAPAN FITUR</p>
          <h2>Informasi yang masuk ke model</h2>
          <div className="feature-list">
            {featureGroups.map((item) => (
              <div className="feature-item" key={item.title}>
                <strong>{item.title}</strong>
                <code>{item.fields}</code>
              </div>
            ))}
          </div>
          <p className="method-footnote">
            <Info size={14} className="footnote-icon" />
            <span>Harga yang digunakan untuk target adalah adjusted close. Baris yang tidak valid dan duplikat dibuang; harga tidak diinterpolasi.</span>
          </p>
        </section>

        <section className="content-section method-card">
          <p className="eyebrow">MODEL KANDIDAT</p>
          <h2>Dua pasang untuk dibandingkan</h2>
          <div className="model-pair-list">
            <div className="model-pair">
              <span className="pair-index">A</span>
              <div className="pair-body">
                <strong>Linear Regression</strong>
                <p>Estimasi besar return.</p>
                <strong>Logistic Regression</strong>
                <p>Estimasi peluang arah naik.</p>
              </div>
              <span className="pair-role">Baseline</span>
            </div>
            <div className="model-pair">
              <span className="pair-index">B</span>
              <div className="pair-body">
                <strong>HistGradientBoosting</strong>
                <p>Regressor untuk return, classifier untuk arah.</p>
              </div>
              <span className="pair-role">Pembanding</span>
            </div>
          </div>
          <p className="method-footnote">
            <Info size={14} className="footnote-icon" />
            <span>Satu pasang dipilih sebagai model utama setelah hasil time-based holdout dibandingkan. Boosting tetap menjadi kandidat sampai menang konsisten.</span>
          </p>
        </section>
      </div>

      <section className="content-section sector-method">
        <div className="sector-method-head">
          <p className="eyebrow">CAKUPAN</p>
          <h2>Model dilatih per sektor dan horizon</h2>
        </div>
        <div className="sector-method-list">
          {sectors.map((sector) => (
            <span key={sector.id}>{sector.label}</span>
          ))}
        </div>
      </section>

      <section className="method-caveat">
        <div className="method-caveat-copy">
          <Info size={16} className="footnote-icon" />
          <div>
            <strong>Batas penggunaan</strong>
            <p>Harga dan return tidak pasti. Prediksi proyek ini adalah hasil riset, bukan saran membeli atau menjual saham.</p>
          </div>
        </div>
        <Link href="/monitoring/" className="method-caveat-link">
          Lihat pemantauan data <ArrowRight size={14} />
        </Link>
      </section>
    </div>
  )
}