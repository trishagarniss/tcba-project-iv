import { Inter } from 'next/font/google'
import './globals.css'
import AppShell from './components/app-shell'

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata = {
  title: 'LenSaham — Analitik Pasar & Prediksi Saham BEI',
  description:
    'Dashboard analitik finansial untuk memantau data historis saham BEI dan hasil inferensi Machine Learning dari snapshot proyek.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="id" className={inter.variable}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
