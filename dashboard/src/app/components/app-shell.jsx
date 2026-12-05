'use client'

import { useState } from 'react'
import { SettingsProvider } from './settings-context'
import AppHeader from './app-header'
import FloatingSidebar from './floating-sidebar'
import SiteFooter from './site-footer'

export default function AppShell({ children }) {
  const [drawerOpen, setDrawerOpen] = useState(false)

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
