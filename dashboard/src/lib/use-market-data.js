'use client'

import { useCallback, useEffect, useState } from 'react'
import { market as bundledSnapshot } from './market-data'

export function useMarketData() {
  const endpoint = process.env.NEXT_PUBLIC_DASHBOARD_API_URL || '/market-snapshot.json'
  const isRemoteApi = Boolean(process.env.NEXT_PUBLIC_DASHBOARD_API_URL)

  const [data, setData] = useState(isRemoteApi ? null : bundledSnapshot)
  const [loading, setLoading] = useState(isRemoteApi)
  const [error, setError] = useState('')
  const [sourceMode, setSourceMode] = useState(isRemoteApi ? 'api' : 'snapshot')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(endpoint, { cache: 'no-store' })
      if (!res.ok) {
        throw new Error(`Endpoint merespons status ${res.status}`)
      }
      const json = await res.json()
      setData(json)
      setSourceMode(isRemoteApi || json.data_mode === 'api' ? 'api' : 'snapshot')
    } catch (err) {
      setError(err?.message || 'Gagal memuat data pasar.')
      if (!isRemoteApi && !data) {
        setData(bundledSnapshot)
      }
    } finally {
      setLoading(false)
    }
  }, [endpoint, isRemoteApi]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Start the initial network request after mount; load owns its async state updates.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  return { data, loading, error, sourceMode, retry: load }
}
