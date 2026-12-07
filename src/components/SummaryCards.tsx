import { Award, CalendarRange, TrendingUp, Wallet } from 'lucide-react'
import { useState } from 'react'
import type { Transaction } from '../types/receipt'
import { formatRupiah } from '../utils/formatters'

interface SummaryCardsProps {
  transactions: Transaction[]
}

export function SummaryCards({ transactions }: SummaryCardsProps) {
  const [{ currentYearMonth, monthLabel }] = useState(() => {
    const now = new Date()
    return {
      currentYearMonth: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
      monthLabel: new Intl.DateTimeFormat('id-ID', {
        month: 'long',
        year: 'numeric',
      }).format(now),
    }
  })

  const totalAllExpense = transactions.reduce((sum, t) => sum + t.total, 0)

  const monthlyTransactions = transactions.filter((t) =>
    t.date.startsWith(currentYearMonth),
  )

  const totalMonthlyExpense = monthlyTransactions.reduce((sum, t) => sum + t.total, 0)
  const monthlyReceiptCount = monthlyTransactions.length

  const categoryTotals = new Map<string, number>()
  for (const trx of transactions) {
    categoryTotals.set(
      trx.category,
      (categoryTotals.get(trx.category) || 0) + trx.total,
    )
  }

  let topCategoryName = 'Belum ada'
  let topCategoryAmount = 0
  for (const [cat, amount] of categoryTotals.entries()) {
    if (amount > topCategoryAmount) {
      topCategoryAmount = amount
      topCategoryName = cat
    }
  }

  const averagePerTransaction =
    transactions.length > 0
      ? Math.round(totalAllExpense / transactions.length)
      : 0

  return (
    <section
      aria-label="Ringkasan Keuangan"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {/* Kartu Utama: Solid Deep Petrol (non-AI, editorial fintech) */}
      <div className="overflow-hidden rounded-xl border border-[#0B3B48] bg-[#0F4C5C] p-5 text-[#FAF8F3] shadow-[0_2px_6px_rgba(15,76,92,0.18)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-[#B8D8E0]">Total Semua Pengeluaran</p>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/12 text-[#FDE68A]">
            <Wallet className="h-4 w-4" />
          </span>
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums">
          {formatRupiah(totalAllExpense)}
        </p>
        <p className="mt-1.5 text-xs text-[#B8D8E0]/85">
          {transactions.length} transaksi tersimpan
        </p>
      </div>

      {/* Kartu 2: Pengeluaran Bulan Ini */}
      <div className="rounded-xl border border-[#CFC8BC] border-t-[3px] border-t-[#EA580C] bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(28,25,23,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#57534E]">Pengeluaran Bulan Ini</p>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFEDD5] text-[#C2410C]">
            <CalendarRange className="h-4 w-4" />
          </span>
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight text-[#1C1917] tabular-nums">
          {formatRupiah(totalMonthlyExpense)}
        </p>
        <p className="mt-1.5 text-xs font-medium text-[#C2410C]">
          {monthlyReceiptCount} struk di {monthLabel}
        </p>
      </div>

      {/* Kartu 3: Kategori Terbesar */}
      <div className="rounded-xl border border-[#CFC8BC] border-t-[3px] border-t-[#D97706] bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(28,25,23,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#57534E]">Kategori Terbesar</p>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
            <Award className="h-4 w-4" />
          </span>
        </div>
        <p className="mt-3 truncate text-xl font-bold tracking-tight text-[#1C1917]">
          {topCategoryName}
        </p>
        <p className="mt-1.5 text-xs font-semibold text-[#B45309] tabular-nums">
          {topCategoryAmount > 0 ? formatRupiah(topCategoryAmount) : 'Belum ada transaksi'}
        </p>
      </div>

      {/* Kartu 4: Rata-rata per Transaksi */}
      <div className="rounded-xl border border-[#CFC8BC] border-t-[3px] border-t-[#059669] bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(28,25,23,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#57534E]">Rata-rata per Transaksi</p>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D1FAE5] text-[#047857]">
            <TrendingUp className="h-4 w-4" />
          </span>
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight text-[#1C1917] tabular-nums">
          {formatRupiah(averagePerTransaction)}
        </p>
        <p className="mt-1.5 text-xs font-medium text-[#047857]">
          Dari {transactions.length || 0} transaksi
        </p>
      </div>
    </section>
  )
}

