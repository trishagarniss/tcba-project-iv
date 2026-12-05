import Link from 'next/link'
import { ArrowRight, CircleAlert, CircleCheck, Clock3 } from 'lucide-react'
import { formatDate, market, sectorLabel } from '../../lib/market-data'

export const metadata = { title: 'Pemantauan | AruSaham' }

export default function MonitoringPage() {
  const drift = market.drift
  const features = [...(market.drift_features || [])].sort((a, b) => Number(b.psi || 0) - Number(a.psi || 0))
  const performance = market.performance
  return (
    <div className="page-wrap page-wrap-wide">
      <div className="page-date"><Clock3 size={15}/> PEMANTAUAN RISET <span className="date-divider"/> DIAGNOSTIK MODEL</div>
      <section className="simple-heading"><p className="eyebrow">03 / PERIKSA PERUBAHAN</p><h1>Distribusi berubah?</h1><p>Lihat perubahan fitur dan kesiapan evaluasi aktual. Drift adalah alasan untuk memeriksa data, bukan bukti model gagal.</p></section>

      <section className="monitor-lead">
        <div className="monitor-number"><span>PASANGAN SEKTOR–FITUR BERUBAH</span><strong>{drift?.drifted_sector_features ?? '—'}<small> / {drift?.checked_sector_features ?? '—'}</small></strong><p>pada pemeriksaan distribusi terbaru</p></div>
        <div className="monitor-period"><span>JENDELA PEMBANDING</span><p><b>{drift?.current_sessions ?? '—'} sesi terbaru</b><br/>{formatDate(drift?.current_from)} — {formatDate(drift?.current_through)}</p><p><b>{drift?.reference_sessions ?? '—'} sesi referensi</b><br/>{formatDate(drift?.reference_from)} — {formatDate(drift?.reference_through)}</p></div>
        <div className="monitor-advice"><CircleAlert size={19}/><p>Drift fitur belum membuktikan model salah. Periksa sumber dan kualitas data, lalu tunggu hasil aktual untuk menilai performa.</p><Link href="/methodology/">Cara pemeriksaan <ArrowRight size={14}/></Link></div>
      </section>

      <section className="content-section drift-table-section">
        <div className="section-head"><div><p className="eyebrow">RINCIAN PERUBAHAN</p><h2>Distribusi fitur</h2></div><span className="small-meta">PSI ≥ 0,20 = peringatan · PSI ≥ 0,25 = tinggi</span></div>
        <div className="stock-table-wrap">
          <table className="stock-table drift-table"><thead><tr><th>Sektor</th><th>Fitur</th><th>PSI</th><th>KS p terkoreksi</th><th>Status</th></tr></thead>
            <tbody>{features.map((row) => <tr key={`${row.sector}-${row.feature}`}><td>{sectorLabel(row.sector)}</td><td className="feature-code">{row.feature}</td><td className="number-cell">{row.psi === '' ? '—' : Number(row.psi).toFixed(3)}</td><td className="number-cell">{row.ks_p_adjusted === '' ? '—' : Number(row.ks_p_adjusted).toPrecision(2)}</td><td><span className={row.severity === 'high' ? 'status status-high' : row.status === 'drift_detected' ? 'status status-warn' : 'status status-ok'}>{row.status === 'insufficient_data' ? 'Data kurang' : row.status === 'drift_detected' ? 'Berubah' : 'Stabil'}</span></td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="performance-block">
        <div className="performance-mark">HASIL AKTUAL</div>
        <div><h2>{performance?.status === 'evaluated' ? 'Evaluasi tersedia' : 'Belum ada ramalan matang'}</h2><p>{performance?.status === 'evaluated' ? `${performance.evaluated_forecasts} ramalan telah dipasangkan dengan hasil aktual.` : 'Model perlu menunggu harga aktual selama horizon penuh sebelum MAE dan balanced accuracy dapat dihitung.'}</p></div>
        <div className="performance-status">{performance?.status === 'evaluated' ? <CircleCheck size={18}/> : <Clock3 size={18}/>}<span>{performance?.evaluated_forecasts ?? 0} ramalan dievaluasi</span></div>
      </section>
      <p className="method-footnote">KS = uji beda distribusi dengan nilai p terkoreksi Benjamini–Hochberg. PSI dan ambangnya merupakan panduan awal yang perlu dikalibrasi terhadap data proyek.</p>
    </div>
  )
}
