'use client'

import { useMemo } from 'react'
import EChartBox from './echart-box'
import { formatDate, formatPrice } from '../../lib/format'
import { useSettings } from './settings-context'

export default function PriceChart({
  points = [],
  projections = [],
  model = 'baseline',
  range = 90,
  label = 'Harga Penyesuaian (Adj. Close)',
}) {
  const { settings } = useSettings()

  const sliced = useMemo(() => points.slice(-Math.max(5, range)), [points, range])

  const chartData = useMemo(() => {
    if (!sliced.length) {
      return { dates: [], actuals: [], predicted: [] }
    }

    const lastPoint = sliced.at(-1)
    const lastPrice = Number(lastPoint.adj_close ?? lastPoint.close)
    const dates = sliced.map((p) => p.date)
    const actuals = sliced.map((p) => Number(p.adj_close ?? p.close))
    const predicted = new Array(sliced.length).fill(null)

    const sortedProj = [...projections].sort(
      (a, b) => Number(a.horizon_trading_days) - Number(b.horizon_trading_days)
    )

    if (sortedProj.length > 0 && Number.isFinite(lastPrice)) {
      predicted[sliced.length - 1] = lastPrice
      for (const proj of sortedProj) {
        const h = Number(proj.horizon_trading_days)
        const ret =
          model === 'boosting'
            ? Number(proj.predicted_return_histgb)
            : Number(proj.predicted_return)
        if (!Number.isFinite(ret)) continue
        dates.push(`+${h}H`)
        actuals.push(null)
        predicted.push(Number((lastPrice * (1 + ret)).toFixed(2)))
      }
    }

    return { dates, actuals, predicted }
  }, [sliced, projections, model])

  const option = useMemo(() => {
    const numFmt = settings.numberFormat
    const tz = settings.timezone

    return {
      animationDuration: 280,
      grid: { top: 24, right: 20, bottom: 32, left: 66 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#FFFFFF',
        borderColor: '#E9EDE9',
        borderWidth: 1,
        textStyle: { color: '#202A25', fontSize: 12, fontFamily: 'Inter, sans-serif' },
        formatter: (params) => {
          if (!params || !params.length) return ''
          const rawLabel = params[0].axisValue
          const formattedLabel = rawLabel.startsWith('+')
            ? `Proyeksi ${rawLabel.replace('+', '')} Bursa`
            : formatDate(rawLabel, tz)
          const lines = params
            .filter((item) => item.value !== null && item.value !== undefined)
            .map(
              (item) =>
                `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:4px;">
                  <span style="display:inline-flex;align-items:center;gap:6px;color:#5B6660;">
                    <span style="width:8px;height:8px;border-radius:50%;background:${item.color};"></span>
                    ${item.seriesName}
                  </span>
                  <strong style="font-variant-numeric:tabular-nums;">${formatPrice(item.value, numFmt)}</strong>
                </div>`
            )
          return `<div style="font-weight:600;margin-bottom:4px;">${formattedLabel}</div>${lines.join('')}`
        },
      },
      legend: {
        top: 0,
        right: 8,
        itemWidth: 14,
        itemHeight: 8,
        textStyle: { color: '#5B6660', fontSize: 12 },
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: chartData.dates,
        axisLine: { lineStyle: { color: '#E9EDE9' } },
        axisTick: { show: false },
        axisLabel: {
          color: '#87918B',
          fontSize: 11,
          formatter: (val) => (val.startsWith('+') ? val : val.slice(5)),
        },
      },
      yAxis: {
        type: 'value',
        scale: true,
        splitLine: { lineStyle: { color: '#EEF1EE', type: 'dashed' } },
        axisLabel: {
          color: '#87918B',
          fontSize: 11,
          formatter: (val) => new Intl.NumberFormat(numFmt === 'en' ? 'en-US' : 'id-ID').format(val),
        },
      },
      series: [
        {
          name: 'Harga Aktual',
          type: 'line',
          data: chartData.actuals,
          smooth: 0.15,
          showSymbol: false,
          symbolSize: 6,
          itemStyle: { color: '#16A36A' },
          lineStyle: { color: '#16A36A', width: 2.2 },
          areaStyle: {
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(22, 163, 106, 0.16)' },
                { offset: 1, color: 'rgba(22, 163, 106, 0.0)' },
              ],
            },
          },
        },
        ...(chartData.predicted.some((v) => v !== null)
          ? [
              {
                name: 'Proyeksi ML',
                type: 'line',
                data: chartData.predicted,
                smooth: false,
                symbol: 'circle',
                symbolSize: 7,
                itemStyle: { color: '#8271C8' },
                lineStyle: { color: '#8271C8', width: 2, type: 'dashed' },
              },
            ]
          : []),
      ],
    }
  }, [chartData, settings.numberFormat, settings.timezone])

  return (
    <div className="price-chart-block">
      <EChartBox
        option={option}
        height={320}
        empty={!sliced.length}
        emptyTitle="Riwayat harga untuk saham ini belum tersedia."
        ariaLabel={`${label}, ${sliced.length} sesi historis dan proyeksi ML. Gunakan tombol panah kiri dan kanan untuk menelusuri titik data.`}
        keyboardLength={chartData.dates.length}
        formatAnnouncement={(idx) => {
          const d = chartData.dates[idx]
          const val = chartData.actuals[idx] ?? chartData.predicted[idx]
          const dateLabel = d?.startsWith('+') ? `Proyeksi ${d}` : formatDate(d, settings.timezone)
          return `${dateLabel}: ${formatPrice(val, settings.numberFormat)}`
        }}
      />
      <div className="chart-caption-row">
        <span>
          <i className="legend-dot is-actual" /> Harga aktual historis ({sliced.length} sesi)
        </span>
        {projections.length > 0 && (
          <span>
            <i className="legend-dot is-predicted" /> Implied target ML (+3H, +5H, +7H)
          </span>
        )}
      </div>
    </div>
  )
}
