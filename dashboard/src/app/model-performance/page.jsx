import { Activity, BrainCircuit, ChartNoAxesCombined } from 'lucide-react'
import { market, sectorLabel } from '../../lib/market-data'

export const metadata = { title: 'Model Performance | LenSaham' }

const metricFields = [
  ['MAE return', 'linear_mae_return', 'return'],
  ['RMSE return', 'linear_rmse_return', 'return'],
  ['Akurasi arah', 'logistic_accuracy', 'percent'],
  ['Balanced accuracy', 'logistic_balanced_accuracy', 'percent'],
]
const fmt = (value, kind) => Number.isFinite(Number(value)) ? kind === 'percent' ? `${(Number(value) * 100).toFixed(1)}%` : `${(Number(value) * 100).toFixed(2)}%` : '—'

export default function ModelPerformancePage() {
  const evaluations = market.model_evaluations || []
  const aggregate = metricFields.map(([label, key, kind]) => {
    const items = evaluations.filter((row) => Number.isFinite(Number(row[key])))
    const weight = items.reduce((sum, row) => sum + Number(row.test_rows || 0), 0)
    const value = weight ? items.reduce((sum, row) => sum + Number(row[key]) * Number(row.test_rows || 0), 0) / weight : null
    return { label, key, kind, value }
  })
  return <div className="page-wrap page-wrap-wide">
    <div className="page-date">LENSAHAM <span className="date-divider"/> EVALUASI HISTORIS</div>
    <section className="simple-heading"><p className="eyebrow">MODEL PERFORMANCE</p><h1>Kinerja model</h1><p>Metrik di bawah berasal dari evaluasi holdout berbasis waktu yang tersimpan di snapshot. Nilai agregat dibobotkan menurut jumlah baris uji.</p></section>
    <section className="kpi-grid kpi-grid-3 prediction-summary" aria-label="Ringkasan evaluasi">
      <article className="kpi-card"><span>Evaluasi sektor × horizon</span><strong>{evaluations.length || '—'}</strong><small>rekaman evaluasi tersedia</small></article>
      <article className="kpi-card"><span>Versi registry</span><strong>{market.model_registry_updated_at ? new Date(market.model_registry_updated_at).toLocaleDateString('id-ID') : '—'}</strong><small>pembaruan registry model</small></article>
      <article className="kpi-card"><span>Baris uji</span><strong>{evaluations.reduce((sum, row) => sum + Number(row.test_rows || 0), 0).toLocaleString('id-ID')}</strong><small>akumulasi seluruh evaluasi</small></article>
    </section>
    <section className="content-section performance-page-section">
      <div className="section-head"><div><p className="eyebrow">MODEL BASELINE</p><h2>Ringkasan metrik</h2></div><span className="small-meta">Agregat tertimbang · bukan metrik live</span></div>
      <div className="performance-metric-grid">{aggregate.map((metric) => <article className="performance-metric" key={metric.key}><span>{metric.label}</span><strong>{metric.value === null ? '—' : fmt(metric.value, metric.kind)}</strong><small>{metric.kind === 'return' ? 'error return rata-rata' : 'hasil klasifikasi arah'}</small></article>)}</div>
      <p className="method-footnote">MAE dan RMSE dinyatakan sebagai persentase return. Akurasi bukan jaminan performa pada periode berikutnya. Metrik boosting tersedia per sektor dan horizon pada tabel berikut.</p>
    </section>
    <section className="content-section performance-page-section">
      <div className="section-head"><div><p className="eyebrow">RINCIAN HOLDOUT</p><h2>Per sektor dan horizon</h2></div></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Sektor</th><th>Horizon</th><th>Model</th><th>MAE return</th><th>RMSE return</th><th>Akurasi</th><th>Balanced acc.</th><th>Baris uji</th></tr></thead><tbody>{evaluations.flatMap((row) => [
        { label:'Baseline', mae:row.linear_mae_return, rmse:row.linear_rmse_return, accuracy:row.logistic_accuracy, balanced:row.logistic_balanced_accuracy },
        { label:'Boosting', mae:row.hist_gradient_boosting_regressor_mae_return, rmse:row.hist_gradient_boosting_regressor_rmse_return, accuracy:row.hist_gradient_boosting_classifier_accuracy, balanced:row.hist_gradient_boosting_classifier_balanced_accuracy },
      ].map((model) => <tr key={`${row.sector}-${row.horizon_trading_days}-${model.label}`}><td>{sectorLabel(row.sector)}</td><td>{row.horizon_trading_days} hari</td><td>{model.label}</td><td className="number-cell">{fmt(model.mae,'return')}</td><td className="number-cell">{fmt(model.rmse,'return')}</td><td className="number-cell">{fmt(model.accuracy,'percent')}</td><td className="number-cell">{fmt(model.balanced,'percent')}</td><td className="number-cell">{Number(row.test_rows || 0).toLocaleString('id-ID')}</td></tr>))}</tbody></table></div>
      {!evaluations.length && <div className="state-box"><BrainCircuit size={20}/><strong>Belum ada hasil evaluasi</strong><p>Snapshot belum memuat metrik model.</p></div>}
    </section>
    <p className="method-footnote"><Activity size={14}/> Evaluasi historis ini berbeda dari hasil prediksi terbaru; pembandingan aktual terhadap prediksi live belum tersedia pada halaman ini.</p>
  </div>
}
