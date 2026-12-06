'use client'

import { useMemo, useState } from 'react'
import { BrainCircuit } from 'lucide-react'
import { formatDate, formatDateTime, sectorLabel, sectors } from '../../lib/format'
import { useMarketData } from '../../lib/use-market-data'
import { ErrorBanner } from '../components/ui-states'

const PAGE_SIZE = 20

const kpiFields = [
  {
    label: 'MAE Regresi Linear',
    key: 'linear_mae_return',
    kind: 'return',
    note: 'error return rata-rata',
  },
  {
    label: 'MAE Boosting Regressor',
    key: 'hist_gradient_boosting_regressor_mae_return',
    kind: 'return',
    note: 'error return rata-rata',
  },
  {
    label: 'Akurasi Regresi Logistik',
    key: 'logistic_accuracy',
    kind: 'percent',
    note: 'klasifikasi arah',
  },
  {
    label: 'Akurasi Boosting Classifier',
    key: 'hist_gradient_boosting_classifier_accuracy',
    kind: 'percent',
    note: 'klasifikasi arah',
  },
]

const fmt = (value, kind) => {
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  return kind === 'percent' ? `${(num * 100).toFixed(1)}%` : `${(num * 100).toFixed(2)}%`
}

export default function ModelPerformanceClient() {
  const { data, loading, error, sourceMode, retry } = useMarketData()
  const [selectedSector, setSelectedSector] = useState('ALL')
  const [selectedHorizon, setSelectedHorizon] = useState('ALL')
  const [selectedModel, setSelectedModel] = useState('ALL')
  const [page, setPage] = useState(1)

  const evaluations = useMemo(() => {
    const raw = data?.model_evaluations || []
    const byKey = new Map()
    for (const row of raw) {
      const key = `${row.sector}-${row.horizon_trading_days}`
      byKey.set(key, row)
    }
    return Array.from(byKey.values())
  }, [data])

  const aggregate = useMemo(() => {
    return kpiFields.map((field) => {
      const items = evaluations.filter((row) => Number.isFinite(Number(row[field.key])))
      const weight = items.reduce((sum, row) => sum + Number(row.test_rows || 0), 0)
      const value = weight
        ? items.reduce((sum, row) => sum + Number(row[field.key]) * Number(row.test_rows || 0), 0) / weight
        : null
      return { ...field, value }
    })
  }, [evaluations])

  const sectorSummary = useMemo(() => {
    const bySector = new Map()
    for (const row of evaluations) {
      if (!bySector.has(row.sector)) {
        bySector.set(row.sector, {
          trainRows: Number(row.train_rows || 0),
          testRows: Number(row.test_rows || 0),
        })
      }
    }
    let totalTrain = 0
    let totalTest = 0
    for (const item of bySector.values()) {
      totalTrain += item.trainRows
      totalTest += item.testRows
    }
    return { totalTrain, totalTest, sectorCount: bySector.size }
  }, [evaluations])

  const dateRangeText = useMemo(() => {
    const prices = data?.prices || []
    if (!prices.length) return '80% latih · 20% uji'
    let minDate = prices[0].date
    let maxDate = prices[0].date
    for (const p of prices) {
      if (p.date < minDate) minDate = p.date
      if (p.date > maxDate) maxDate = p.date
    }
    return `${formatDate(minDate)} – ${formatDate(maxDate)}`
  }, [data])

  const filteredEvaluations = useMemo(() => {
    const rows = evaluations.filter((row) => {
      if (selectedSector !== 'ALL' && row.sector !== selectedSector) return false
      if (selectedHorizon !== 'ALL' && Number(row.horizon_trading_days) !== Number(selectedHorizon)) {
        return false
      }
      return true
    })
    return [...rows].sort((a, b) => {
      if (a.sector !== b.sector) return a.sector.localeCompare(b.sector)
      return Number(a.horizon_trading_days) - Number(b.horizon_trading_days)
    })
  }, [evaluations, selectedSector, selectedHorizon])

  const totalPages = Math.max(1, Math.ceil(filteredEvaluations.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginatedEvaluations = filteredEvaluations.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  if (loading && !data) {
    return (
      <div className="page-wrap page-wrap-wide">
        <div className="state-box">
          <strong>Memuat metrik evaluasi model...</strong>
        </div>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="page-wrap page-wrap-wide">
        <ErrorBanner message={error} onRetry={retry} />
      </div>
    )
  }

  return (
    <div className="page-wrap page-wrap-wide">
      <section className="kpi-grid kpi-grid-3 prediction-summary" aria-label="Ringkasan data dan registry">
        <article className="kpi-card">
          <span>Data yang digunakan</span>
          <strong>{dateRangeText}</strong>
          <small>Split 80% latih / 20% uji (purge 20H)</small>
        </article>
        <article className="kpi-card">
          <span>Terakhir retrain</span>
          <strong>
            {data?.model_registry_updated_at
              ? formatDateTime(data.model_registry_updated_at)
              : '—'}
          </strong>
          <small>pembaruan registry model</small>
        </article>
        <article className="kpi-card">
          <span>Baris uji</span>
          <strong>{sectorSummary.totalTest ? sectorSummary.totalTest.toLocaleString('id-ID') : '—'}</strong>
          <small>
            {sectorSummary.totalTrain
              ? `dari ${sectorSummary.totalTrain.toLocaleString('id-ID')} baris latih (${sectorSummary.sectorCount} sektor)`
              : 'total baris evaluasi holdout'}
          </small>
        </article>
      </section>

      <section className="content-section performance-page-section">
        <div className="section-head">
          <div>
            <p className="eyebrow">RINGKASAN METRIK</p>
            <h2><strong>Evaluasi Holdout</strong></h2>
          </div>
          <span className="small-meta">
            {sourceMode === 'api' ? 'Sumber: API Azure' : 'Sumber: Snapshot lokal'} · Agregat tertimbang
          </span>
        </div>
        <div className="performance-metric-grid">
          {aggregate.map((metric) => (
            <article className="performance-metric" key={metric.key}>
              <span>{metric.label}</span>
              <strong>{metric.value === null ? '—' : fmt(metric.value, metric.kind)}</strong>
              <small>{metric.note}</small>
            </article>
          ))}
        </div>
        <p className="method-footnote">
          MAE dinyatakan sebagai persentase return. Akurasi historis bukan jaminan performa pada periode berikutnya.
        </p>
      </section>

      <section className="content-section performance-page-section">
        <div className="section-head">
          <div>
            <p className="eyebrow">RINCIAN HOLDOUT</p>
            <h2><strong>Per Sektor dan Horizon</strong></h2>
          </div>
          <span className="small-meta">{filteredEvaluations.length} baris evaluasi</span>
        </div>

        <div className="filter-bar" aria-label="Filter rincian holdout">
          <label className="filter-group" aria-label="Filter sektor">
            <span className="filter-label">SEKTOR</span>
            <select
              value={selectedSector}
              onChange={(e) => {
                setSelectedSector(e.target.value)
                setPage(1)
              }}
            >
              <option value="ALL">Semua sektor</option>
              {sectors.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.label}
                </option>
              ))}
            </select>
          </label>

          <label className="filter-group" aria-label="Filter horizon">
            <span className="filter-label">HORIZON</span>
            <select
              value={selectedHorizon}
              onChange={(e) => {
                setSelectedHorizon(e.target.value)
                setPage(1)
              }}
            >
              <option value="ALL">Semua horizon (1H–20H)</option>
              {Array.from({ length: 20 }, (_, i) => i + 1).map((h) => (
                <option key={h} value={h}>
                  {h}H
                </option>
              ))}
            </select>
          </label>

          <div className="filter-group model-choices" role="group" aria-label="Filter model">
            <span className="filter-label">MODEL</span>
            {[
              { id: 'ALL', label: 'Semua' },
              { id: 'linear', label: 'Linear / Logistik' },
              { id: 'boosting', label: 'Boosting' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={selectedModel === m.id}
                className={selectedModel === m.id ? 'filter-choice chosen' : 'filter-choice'}
                onClick={() => {
                  setSelectedModel(m.id)
                  setPage(1)
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Sektor</th>
                <th>Horizon</th>
                {selectedModel !== 'boosting' && (
                  <>
                    <th className="number-cell">MAE Linear</th>
                    <th className="number-cell">Akurasi Logistik</th>
                  </>
                )}
                {selectedModel !== 'linear' && (
                  <>
                    <th className="number-cell">MAE Boosting</th>
                    <th className="number-cell">Akurasi Boosting</th>
                  </>
                )}
                <th className="number-cell">Baris uji</th>
              </tr>
            </thead>
            <tbody>
              {paginatedEvaluations.map((row) => (
                <tr key={`${row.sector}-${row.horizon_trading_days}`}>
                  <td>{sectorLabel(row.sector)}</td>
                  <td>{row.horizon_trading_days}H</td>
                  {selectedModel !== 'boosting' && (
                    <>
                      <td className="number-cell">{fmt(row.linear_mae_return, 'return')}</td>
                      <td className="number-cell">{fmt(row.logistic_accuracy, 'percent')}</td>
                    </>
                  )}
                  {selectedModel !== 'linear' && (
                    <>
                      <td className="number-cell">
                        {fmt(row.hist_gradient_boosting_regressor_mae_return, 'return')}
                      </td>
                      <td className="number-cell">
                        {fmt(row.hist_gradient_boosting_classifier_accuracy, 'percent')}
                      </td>
                    </>
                  )}
                  <td className="number-cell">{Number(row.test_rows || 0).toLocaleString('id-ID')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="table-pagination" role="navigation" aria-label="Navigasi halaman">
            <span className="small-meta">
              Halaman {currentPage} dari {totalPages}
            </span>
            <div className="pagination-controls">
              <button
                type="button"
                className="filter-choice"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </button>
              <button
                type="button"
                className="filter-choice"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}

        {!filteredEvaluations.length && (
          <div className="state-box">
            <BrainCircuit size={20} />
            <strong>Belum ada hasil evaluasi</strong>
            <p>Data evaluasi model belum tersedia dari API.</p>
          </div>
        )}
      </section>
    </div>
  )
}
