'use client'

import { AlertCircle, AlertTriangle, ArrowDownRight, ArrowUpRight, Inbox, Minus, RefreshCw } from 'lucide-react'
import { formatDate } from '../../lib/format'

export function DirectionBadge({ direction, value = null }) {
  const isUp = direction === 'UP' || (direction == null && Number(value) > 0)
  const isNeutral = direction === 'NEUTRAL' || (direction == null && Number(value) === 0)

  if (isNeutral) {
    return (
      <span className="dir-badge is-neutral">
        <Minus size={13} strokeWidth={2.2} aria-hidden="true" />
        <span>Netral</span>
      </span>
    )
  }

  return isUp ? (
    <span className="dir-badge is-up">
      <ArrowUpRight size={13} strokeWidth={2.2} aria-hidden="true" />
      <span>Naik</span>
    </span>
  ) : (
    <span className="dir-badge is-down">
      <ArrowDownRight size={13} strokeWidth={2.2} aria-hidden="true" />
      <span>Turun / Datar</span>
    </span>
  )
}

export function SkeletonCards({ count = 4 }) {
  return (
    <div className="kpi-grid" aria-busy="true" aria-label="Memuat metrik">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="card skeleton-card">
          <div className="skeleton-line w-40" />
          <div className="skeleton-line w-65 h-lg" />
          <div className="skeleton-line w-50" />
        </div>
      ))}
    </div>
  )
}

export function ChartSkeleton({ height = 320 }) {
  return (
    <div className="chart-skeleton" style={{ height }} aria-busy="true" aria-label="Memuat grafik">
      <div className="skeleton-line w-35" />
      <div className="skeleton-block" />
    </div>
  )
}

export function EmptyState({ title = 'Tidak ada data', description = 'Ubah filter atau rentang waktu untuk melihat catatan yang tersedia.' }) {
  return (
    <div className="state-box state-empty">
      <Inbox size={24} strokeWidth={1.7} aria-hidden="true" />
      <strong>{title}</strong>
      <p>{description}</p>
    </div>
  )
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="state-box state-error" role="alert">
      <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" />
      <div className="state-error-copy">
        <strong>Gagal memuat data</strong>
        <p>{message || 'Terjadi gangguan saat membaca sumber data.'}</p>
      </div>
      {onRetry && (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          <RefreshCw size={14} strokeWidth={1.8} />
          <span>Coba lagi</span>
        </button>
      )}
    </div>
  )
}

export function StaleBanner({ asOf, sourceMode = 'snapshot', timezone = 'WIB' }) {
  const staleMessage = sourceMode === 'api'
    ? 'data dari Azure Gold API belum diperbarui sejak tanggal tersebut.'
    : 'snapshot lokal statis dan belum terhubung ke pembaruan harian otomatis.'

  return (
    <div className="stale-banner" role="status">
      <AlertTriangle size={16} strokeWidth={1.8} aria-hidden="true" />
      <span>
        Data terakhir bertanggal <strong>{formatDate(asOf, timezone)}</strong> ({staleMessage})
      </span>
    </div>
  )
}
