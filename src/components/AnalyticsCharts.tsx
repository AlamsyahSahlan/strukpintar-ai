import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ExpenseCategory, Transaction } from '../types/receipt'
import {
  CATEGORY_COLORS,
  formatIndonesianDate,
  formatRupiah,
  formatShortRupiah,
} from '../utils/formatters'

interface AnalyticsChartsProps {
  transactions: Transaction[]
}

export function AnalyticsCharts({ transactions }: AnalyticsChartsProps) {
  const [trendMode, setTrendMode] = useState<'daily' | 'weekly'>('daily')

  const categoryData = useMemo(() => {
    const totals = new Map<ExpenseCategory, number>()
    let grandTotal = 0
    for (const trx of transactions) {
      totals.set(trx.category, (totals.get(trx.category) || 0) + trx.total)
      grandTotal += trx.total
    }

    return Array.from(totals.entries())
      .map(([name, value]) => ({
        name,
        value,
        percentage: grandTotal > 0 ? Math.round((value / grandTotal) * 100) : 0,
        color: CATEGORY_COLORS[name] || '#64748B',
      }))
      .sort((a, b) => b.value - a.value)
  }, [transactions])

  const trendData = useMemo(() => {
    if (trendMode === 'daily') {
      const byDate = new Map<string, number>()
      for (const trx of transactions) {
        byDate.set(trx.date, (byDate.get(trx.date) || 0) + trx.total)
      }
      return Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-10)
        .map(([isoDate, total]) => ({
          label: formatIndonesianDate(isoDate).replace(/\s\d{4}$/, ''),
          fullLabel: formatIndonesianDate(isoDate),
          total,
        }))
    }

    const byWeek = new Map<string, { sortKey: string; total: number }>()
    for (const trx of transactions) {
      const [y, m, d] = trx.date.split('-').map(Number)
      if (!y || !m || !d) continue
      const weekNum = Math.ceil(d / 7)
      const monthShort = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(
        new Date(y, m - 1, 1),
      )
      const label = `Minggu ${weekNum} ${monthShort}`
      const sortKey = `${y}-${String(m).padStart(2, '0')}-W${weekNum}`
      const existing = byWeek.get(label)
      byWeek.set(label, {
        sortKey,
        total: (existing?.total || 0) + trx.total,
      })
    }

    return Array.from(byWeek.entries())
      .sort(([, a], [, b]) => a.sortKey.localeCompare(b.sortKey))
      .map(([label, info]) => ({
        label,
        fullLabel: label,
        total: info.total,
      }))
  }, [transactions, trendMode])

  const maxTrendTotal = useMemo(
    () => trendData.reduce((max, item) => Math.max(max, item.total), 0),
    [trendData],
  )

  return (
    <section
      aria-label="Grafik Pengeluaran"
      className="grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      {/* Komposisi per Kategori */}
      <div className="overflow-hidden rounded-xl border border-[#CFC8BC] bg-white shadow-[0_1px_3px_rgba(28,25,23,0.06)]">
        <div className="border-b border-[#F2D5DC] bg-[#FDF2F4] px-5 py-3.5 sm:px-6">
          <h3 className="text-sm font-bold text-[#1C1917]">
            Komposisi per Kategori
          </h3>
          <p className="mt-0.5 text-xs text-[#7F4A57]">
            Persentase pengeluaran berdasarkan kategori belanja
          </p>
        </div>

        <div className="p-5 sm:p-6">
        {categoryData.length === 0 ? (
          <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-[#D6D0C4] bg-[#FAF8F3] text-xs text-[#78716C]">
            Belum ada data transaksi
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
            <div className="h-52 sm:col-span-5">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2.5}
                    cornerRadius={4}
                    strokeWidth={0}
                  >
                    {categoryData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => [formatRupiah(Number(val || 0)), 'Total']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #D6D0C4',
                      backgroundColor: '#FAF8F3',
                      fontSize: '12px',
                      boxShadow: '0 4px 14px rgba(28,25,23,0.08)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-3 sm:col-span-7">
              {categoryData.map((cat) => (
                <div key={cat.name}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-semibold text-[#292524]">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </span>
                    <span className="text-[#57534E] tabular-nums">
                      <strong className="font-bold text-[#1C1917]">
                        {formatRupiah(cat.value)}
                      </strong>{' '}
                      <span className="text-[#78716C]">({cat.percentage}%)</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EFECE3]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(4, cat.percentage)}%`,
                        backgroundColor: cat.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Tren Pengeluaran */}
      <div className="overflow-hidden rounded-xl border border-[#CFC8BC] bg-white shadow-[0_1px_3px_rgba(28,25,23,0.06)]">
        <div className="flex items-center justify-between gap-2 border-b border-[#C6E8D8] bg-[#ECFDF5] px-5 py-3.5 sm:px-6">
          <div>
            <h3 className="text-sm font-bold text-[#1C1917]">
              Tren Pengeluaran
            </h3>
            <p className="mt-0.5 text-xs text-[#2F6652]">
              Ringkasan pengeluaran per {trendMode === 'daily' ? 'hari' : 'minggu'} (oranye = tertinggi)
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-[#B7DFCC] bg-white/90 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTrendMode('daily')}
              className={`cursor-pointer rounded-md px-3 py-1 font-semibold transition ${
                trendMode === 'daily'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              Harian
            </button>
            <button
              type="button"
              onClick={() => setTrendMode('weekly')}
              className={`cursor-pointer rounded-md px-3 py-1 font-semibold transition ${
                trendMode === 'weekly'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#44403C] hover:text-[#1C1917]'
              }`}
            >
              Mingguan
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
        {trendData.length === 0 ? (
          <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-[#D6D0C4] bg-[#FAF8F3] text-xs text-[#78716C]">
            Belum ada data tren pengeluaran
          </div>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={trendData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE7DD" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#57534E' }}
                  axisLine={{ stroke: '#D6D0C4' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(val) => formatShortRupiah(Number(val || 0))}
                  tick={{ fontSize: 11, fill: '#57534E' }}
                  axisLine={false}
                  tickLine={false}
                  width={78}
                />
                <Tooltip
                  formatter={(val) => [formatRupiah(Number(val || 0)), 'Total']}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullLabel || ''
                  }
                  cursor={{ fill: '#F5F2EB' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #D6D0C4',
                    backgroundColor: '#FAF8F3',
                    fontSize: '12px',
                    boxShadow: '0 4px 14px rgba(28,25,23,0.08)',
                  }}
                />
                <Bar
                  dataKey="total"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={42}
                >
                  {trendData.map((entry) => (
                    <Cell
                      key={entry.label}
                      fill={
                        entry.total === maxTrendTotal && maxTrendTotal > 0
                          ? '#EA580C'
                          : '#0F4C5C'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        </div>
      </div>
    </section>
  )
}

