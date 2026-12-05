import PredictionsTable from '../components/predictions-table'

export const metadata = { title: 'AI Predictions | LenSaham' }

export default function PredictionsPage() {
  return (
    <div className="page-wrap page-wrap-wide predictions-page">
      <section className="simple-heading"><h1>Prediksi Saham</h1><p>Bandingkan estimasi return dan arah saham berdasarkan horizon serta model yang dipilih. Hasil ini merupakan keluaran model dari snapshot data.</p></section>
      <PredictionsTable />
    </div>
  )
}
