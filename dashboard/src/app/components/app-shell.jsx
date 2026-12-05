'use client'

import { useEffect, useRef, useState } from 'react'
import { SettingsProvider } from './settings-context'
import AppHeader from './app-header'
import FloatingSidebar from './floating-sidebar'
import SiteFooter from './site-footer'

export default function AppShell({ children }) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const scrollTimeout = useRef(null)

  useEffect(() => {
    function showScrollbar() {
      document.documentElement.classList.add('is-scrolling')
      window.clearTimeout(scrollTimeout.current)
      scrollTimeout.current = window.setTimeout(() => {
        document.documentElement.classList.remove('is-scrolling')
      }, 700)
    }

    window.addEventListener('scroll', showScrollbar, { passive: true })
    return () => {
      window.removeEventListener('scroll', showScrollbar)
      window.clearTimeout(scrollTimeout.current)
      document.documentElement.classList.remove('is-scrolling')
    }
  }, [])

  return (
    <SettingsProvider>
      <div className="app-frame">
        <FloatingSidebar drawerOpen={drawerOpen} onCloseDrawer={() => setDrawerOpen(false)} />
        <div className="app-workspace">
          <AppHeader onOpenDrawer={() => setDrawerOpen(true)} />
          <main className="main-content">{children}</main>
          <SiteFooter />
        </div>
      </div>
    </SettingsProvider>
  )
}
