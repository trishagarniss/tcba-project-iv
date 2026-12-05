import PredictionsTable from '../components/predictions-table'

export const metadata = { title: 'AI Predictions | LenSaham' }

export default function PredictionsPage() {
  return (
    <div className="page-wrap page-wrap-wide">
      <div className="page-date">LENSAHAM <span className="date-divider"/> ANALISIS MODEL</div>
      <section className="simple-heading"><p className="eyebrow">PREDIKSI MODEL</p><h1>AI Predictions</h1><p>Bandingkan estimasi return dan arah per saham. Hasil adalah keluaran model pada snapshot, bukan rekomendasi transaksi.</p></section>
      <PredictionsTable />
    </div>
  )
}
