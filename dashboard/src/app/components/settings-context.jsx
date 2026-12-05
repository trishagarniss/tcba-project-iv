'use client'

import { createContext, useContext, useEffect, useState } from 'react'

const STORAGE_KEY = 'lensaham_settings_v1'

export const DEFAULT_SETTINGS = {
  defaultHorizon: 5,
  defaultModel: 'baseline',
  defaultRange: 90,
  numberFormat: 'id',
  timezone: 'WIB',
}

const SettingsContext = createContext({
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
  resetSettings: () => {},
  hydrated: false,
})

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        // Hydrate saved preferences from browser storage after mount.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        const savedHorizon = Number(parsed.defaultHorizon)
        setSettings({
          ...DEFAULT_SETTINGS,
          ...parsed,
          defaultHorizon: [5, 20].includes(savedHorizon) ? savedHorizon : DEFAULT_SETTINGS.defaultHorizon,
        })
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setHydrated(true)
    }
  }, [])

  function updateSettings(patch) {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Ignore storage write errors
      }
      return next
    })
  }

  function resetSettings() {
    setSettings(DEFAULT_SETTINGS)
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage remove errors
    }
  }

  return (
    <SettingsContext.Provider value={{ settings, updateSettings, resetSettings, hydrated }}>
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings() {
  return useContext(SettingsContext)
}
