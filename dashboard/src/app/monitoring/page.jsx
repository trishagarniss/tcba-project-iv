import Link from 'next/link'
import { ArrowRight, Info } from 'lucide-react'
import { formatDate, market, sectorLabel } from '../../lib/market-data'

export const metadata = { title: 'Pemantauan | LenSaham' }

export default function MonitoringPage() {
  const drift = market.drift
  const features = [...(market.drift_features || [])].sort((a, b) => Number(b.psi || 0) - Number(a.psi || 0))
  const performance = market.performance

  return (
    <div className="page-wrap page-wrap-wide">
      <section className="simple-heading">
        <h1>Pemantauan Data</h1>
        <p>Pemeriksaan pergeseran distribusi fitur dan kesiapan evaluasi hasil aktual model pada snapshot terbaru.</p>
      </section>

      <section className="kpi-grid kpi-grid-3 prediction-summary" aria-label="Ringkasan pemantauan">
        <article className="kpi-card">
          <span>Pasangan sektor–fitur berubah</span>
          <strong>
            {drift?.drifted_sector_features ?? '—'} / {drift?.checked_sector_features ?? '—'}
          </strong>
          <small>pada pemeriksaan distribusi terbaru</small>
        </article>
        <article className="kpi-card">
          <span>Jendela pembanding</span>
          <strong>
            {drift?.current_sessions ?? '—'} vs {drift?.reference_sessions ?? '—'} sesi
          </strong>
          <small>
            {formatDate(drift?.current_from)} – {formatDate(drift?.current_through)} dibanding{' '}
            {formatDate(drift?.reference_from)} – {formatDate(drift?.reference_through)}
          </small>
        </article>
        <article className="kpi-card">
          <span>Evaluasi hasil aktual</span>
          <strong>{performance?.evaluated_forecasts ?? 0} ramalan</strong>
          <small>
            {performance?.status === 'evaluated'
              ? 'Sudah dipasangkan dengan hasil aktual'
              : 'Menunggu horizon penuh selesai'}
          </small>
        </article>
      </section>

      <section className="content-section performance-page-section">
        <div className="section-head">
          <div>
            <p className="eyebrow">DISTRIBUSI FITUR</p>
            <h2>Rincian pergeseran per sektor</h2>
          </div>
          <span className="small-meta">PSI ≥ 0,20 peringatan · PSI ≥ 0,25 tinggi</span>
        </div>

        <div className="stock-table-wrap">
          <table className="stock-table">
            <thead>
              <tr>
                <th>Sektor</th>
                <th>Fitur</th>
                <th className="number-cell">PSI</th>
                <th className="number-cell">KS p terkoreksi</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {features.length === 0 ? (
                <tr>
                  <td colSpan={5}>Belum ada data pemeriksaan distribusi fitur pada snapshot ini.</td>
                </tr>
              ) : (
                features.map((row) => {
                  const badgeClass =
                    row.severity === 'high'
                      ? 'drift-badge is-high'
                      : row.status === 'drift_detected'
                        ? 'drift-badge is-warn'
                        : 'drift-badge is-ok'
                  const statusLabel =
                    row.status === 'insufficient_data'
                      ? 'Data kurang'
                      : row.status === 'drift_detected'
                        ? 'Berubah'
                        : 'Stabil'

                  return (
                    <tr key={`${row.sector}-${row.feature}`}>
                      <td>{sectorLabel(row.sector)}</td>
                      <td>
                        <code>{row.feature}</code>
                      </td>
                      <td className="number-cell">{row.psi === '' ? '—' : Number(row.psi).toFixed(3)}</td>
                      <td className="number-cell">
                        {row.ks_p_adjusted === '' ? '—' : Number(row.ks_p_adjusted).toPrecision(2)}
                      </td>
                      <td>
                        <span className={badgeClass}>{statusLabel}</span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="method-caveat">
        <div className="method-caveat-copy">
          <Info size={16} className="footnote-icon" />
          <div>
            <strong>Catatan pemantauan</strong>
            <p>
              Pergeseran fitur belum membuktikan model salah; periksa kualitas data dan tunggu hasil aktual. KS adalah
              uji beda distribusi dengan nilai p terkoreksi Benjamini–Hochberg.
            </p>
          </div>
        </div>
        <Link href="/methodology/" className="method-caveat-link">
          Lihat metodologi <ArrowRight size={14} />
        </Link>
      </section>
    </div>
  )
}