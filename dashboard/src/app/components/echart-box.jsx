'use client'

import { useEffect, useRef, useState } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { ChartSkeleton, EmptyState } from './ui-states'

echarts.use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])

export default function EChartBox({
  option,
  height = 320,
  loading = false,
  empty = false,
  emptyTitle = 'Data grafik belum tersedia',
  ariaLabel = 'Grafik data finansial',
  keyboardLength = 0,
  formatAnnouncement,
}) {
  const containerRef = useRef(null)
  const chartRef = useRef(null)
  const [activeIndex, setActiveIndex] = useState(null)

  useEffect(() => {
    if (loading || empty || !containerRef.current) return

    const chart = echarts.init(containerRef.current, undefined, { renderer: 'canvas' })
    chartRef.current = chart
    chart.setOption(option, { notMerge: true })

    const observer = new ResizeObserver(() => {
      chart.resize()
    })
    observer.observe(containerRef.current)

    return () => {
      observer.disconnect()
      chart.dispose()
      chartRef.current = null
    }
  }, [option, loading, empty])

  function handleKeyDown(event) {
    if (!keyboardLength || !chartRef.current) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()

    setActiveIndex((prev) => {
      const current = prev === null ? keyboardLength - 1 : prev
      const next =
        event.key === 'ArrowRight'
          ? Math.min(keyboardLength - 1, current + 1)
          : Math.max(0, current - 1)
      chartRef.current?.dispatchAction({
        type: 'showTip',
        seriesIndex: 0,
        dataIndex: next,
      })
      return next
    })
  }

  function handleFocus() {
    if (!keyboardLength || !chartRef.current) return
    const idx = activeIndex ?? keyboardLength - 1
    setActiveIndex(idx)
    chartRef.current.dispatchAction({
      type: 'showTip',
      seriesIndex: 0,
      dataIndex: idx,
    })
  }

  function handleBlur() {
    setActiveIndex(null)
    chartRef.current?.dispatchAction({ type: 'hideTip' })
  }

  if (loading) return <ChartSkeleton height={height} />
  if (empty) return <EmptyState title={emptyTitle} />

  return (
    <div className="echart-wrapper">
      <div
        ref={containerRef}
        className="echart-canvas"
        style={{ height }}
        tabIndex={keyboardLength > 0 ? 0 : undefined}
        role="img"
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
      />
      {activeIndex !== null && formatAnnouncement && (
        <div className="sr-only" role="status" aria-live="polite">
          {formatAnnouncement(activeIndex)}
        </div>
      )}
    </div>
  )
}
