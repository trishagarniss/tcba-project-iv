'use client'

import { useState } from 'react'
import { Check, RotateCcw, Settings2 } from 'lucide-react'
import { DEFAULT_SETTINGS, useSettings } from '../components/settings-context'

const controls = [
  {
    key: 'defaultHorizon', label: 'Horizon prediksi', hint: 'Pilihan awal pada ringkasan model.',
    options: [[3, '3 hari bursa'], [5, '5 hari bursa'], [7, '7 hari bursa']],
  },
  {
    key: 'defaultModel', label: 'Model awal', hint: 'Model yang dipilih saat membuka ringkasan.',
    options: [['baseline', 'Baseline'], ['ridge', 'Ridge']],
  },
  {
    key: 'defaultRange', label: 'Rentang grafik', hint: 'Jumlah sesi historis pada grafik harga.',
    options: [[30, '30 sesi'], [90, '90 sesi'], [180, '180 sesi']],
  },
  {
    key: 'numberFormat', label: 'Format angka', hint: 'Mengubah pemisah angka dan format persentase.',
    options: [['id', 'Indonesia · 1.234,56'], ['en', 'Internasional · 1,234.56']],
  },
  {
    key: 'timezone', label: 'Zona waktu', hint: 'Dipakai pada tanggal dan waktu yang ditampilkan.',
    options: [['WIB', 'WIB · Asia/Jakarta'], ['UTC', 'UTC']],
  },
]

export default function SettingsPage() {
  const { settings, updateSettings, resetSettings, hydrated } = useSettings()
  const [saved, setSaved] = useState(false)

  function change(key, value) {
    const parsed = ['defaultHorizon', 'defaultRange'].includes(key) ? Number(value) : value
    updateSettings({ [key]: parsed })
    setSaved(true)
  }

  function reset() {
    resetSettings()
    setSaved(false)
  }

  return (
    <div className="page-wrap">
      <div className="simple-heading">
        <p className="eyebrow">PREFERENSI</p>
        <h1>Pengaturan</h1>
        <p>Atur tampilan dan pilihan awal analisis. Preferensi disimpan di browser ini.</p>
      </div>

      <section className="settings-panel" aria-labelledby="analysis-settings-title">
        <div className="settings-panel-head">
          <span className="settings-icon"><Settings2 size={18} /></span>
          <div>
            <h2 id="analysis-settings-title">Preferensi analisis</h2>
            <p>Digunakan pada ringkasan dan grafik yang mendukung pengaturan ini.</p>
          </div>
        </div>

        <div className="settings-fields">
          {controls.map(({ key, label, hint, options }) => (
            <div className="settings-field" key={key}>
              <div className="settings-field-copy">
                <label htmlFor={`setting-${key}`}>{label}</label>
                <small>{hint}</small>
              </div>
              <select
                id={`setting-${key}`}
                value={hydrated ? settings[key] : DEFAULT_SETTINGS[key]}
                onChange={(event) => change(key, event.target.value)}
                disabled={!hydrated}
              >
                {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </div>
          ))}
        </div>
        <div className="settings-actions">
          <button type="button" className="settings-reset" onClick={reset}>
            <RotateCcw size={15} /> Kembalikan default
          </button>
          <span className="settings-saved" role="status">
            {saved && <><Check size={15} /> Tersimpan di browser</>}
          </span>
        </div>
      </section>

      <section className="settings-note" aria-labelledby="data-settings-title">
        <div>
          <p className="eyebrow">SUMBER DATA</p>
          <h2 id="data-settings-title">Snapshot lokal</h2>
          <p>Dashboard membaca data proyek yang tersedia. Pengaturan ini tidak mengaktifkan ingest otomatis atau mengubah data sumber.</p>
        </div>
        <span className="settings-status"><span /> Belum live</span>
      </section>
    </div>
  )
}
