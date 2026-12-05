import { notFound } from 'next/navigation'
import StockDetailView from '../../components/stock-detail-view'
import { market, tickerSlug } from '../../../lib/market-data'

export function generateStaticParams() {
  return market.tickers.map((item) => ({ ticker: tickerSlug(item.ticker) }))
}

export async function generateMetadata({ params }) {
  const { ticker } = await params
  const company = market.tickers.find((item) => tickerSlug(item.ticker).toUpperCase() === ticker.toUpperCase())
  return { title: company ? `${ticker} | LenSaham` : 'Saham | LenSaham' }
}

export default async function StockDetailPage({ params }) {
  const { ticker } = await params
  const fullTicker = `${ticker.toUpperCase()}.JK`
  const company = market.tickers.find((item) => item.ticker === fullTicker)
  if (!company) notFound()

  return <StockDetailView ticker={ticker.toUpperCase()} initialSnapshot={market} />
}