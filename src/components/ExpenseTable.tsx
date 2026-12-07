import {
  Eye,
  FileSpreadsheet,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type Transaction,
} from '../types/receipt'
import {
  CATEGORY_BADGE_CLASSES,
  CATEGORY_COLORS,
  formatIndonesianDate,
  formatRupiah,
} from '../utils/formatters'

interface ExpenseTableProps {
  reportName: string
  transactions: Transaction[]
  isExporting?: boolean
  onExportExcel: (filtered: Transaction[]) => void
  onViewDetail: (transaction: Transaction) => void
  onEditTransaction: (transaction: Transaction) => void
  onDeleteTransaction: (id: string) => void
  onClearSampleTransactions: () => void
}

function isSampleTransaction(trx: Transaction): boolean {
  return Boolean(trx.isSample || trx.id.startsWith('seed-'))
}

export function ExpenseTable({
  reportName,
  transactions,
  isExporting = false,
  onExportExcel,
  onViewDetail,
  onEditTransaction,
  onDeleteTransaction,
  onClearSampleTransactions,
}: ExpenseTableProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<'SEMUA' | ExpenseCategory>(
    'SEMUA',
  )
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return transactions
      .filter((trx) => {
        if (selectedCategory !== 'SEMUA' && trx.category !== selectedCategory) {
          return false
        }
        if (dateFrom && trx.date < dateFrom) {
          return false
        }
        if (dateTo && trx.date > dateTo) {
          return false
        }
        if (q) {
          const matchMerchant = trx.merchant.toLowerCase().includes(q)
          const matchCategory = trx.category.toLowerCase().includes(q)
          const matchItem = trx.items.some((it) => it.name.toLowerCase().includes(q))
          return matchMerchant || matchCategory || matchItem
        }
        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [transactions, searchQuery, selectedCategory, dateFrom, dateTo])

  const grandTotal = useMemo(
    () => filteredTransactions.reduce((sum, t) => sum + t.total, 0),
    [filteredTransactions],
  )

  const sampleCount = useMemo(
    () => transactions.filter(isSampleTransaction).length,
    [transactions],
  )

  const photoCount = useMemo(
    () =>
      filteredTransactions.reduce((sum, trx) => {
        if (trx.receiptImages && trx.receiptImages.length > 0) {
          return sum + trx.receiptImages.filter((u) => u.startsWith('data:image/')).length
        }
        return sum + (trx.receiptImageDataUrl?.startsWith('data:image/') ? 1 : 0)
      }, 0),
    [filteredTransactions],
  )

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedCategory !== 'SEMUA' ||
    Boolean(dateFrom) ||
    Boolean(dateTo)

  const clearFilters = () => {
    setSearchQuery('')
    setSelectedCategory('SEMUA')
    setDateFrom('')
    setDateTo('')
  }

  return (
    <section
      aria-label="Tabel Laporan Pengeluaran"
      className="overflow-hidden rounded-xl border border-[#CFC8BC] bg-white shadow-[0_1px_3px_rgba(28,25,23,0.06)]"
    >
      {/* Header Tabel & Tombol Ekspor */}
      <div className="flex flex-col gap-3 border-b border-[#E5E0D6] bg-[#F5F2EB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 className="text-sm font-bold text-[#1C1917]">
            Laporan Pengeluaran &mdash; {reportName}
          </h2>
          <p className="mt-0.5 text-xs text-[#57534E]">
            Menampilkan {filteredTransactions.length} transaksi belanja
            {photoCount > 0 ? ` • ${photoCount} foto struk ikut di Excel` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sampleCount > 0 && (
            <button
              type="button"
              onClick={onClearSampleTransactions}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus Data Contoh ({sampleCount})</span>
            </button>
          )}
          <button
            type="button"
            disabled={filteredTransactions.length === 0 || isExporting}
            onClick={() => onExportExcel(filteredTransactions)}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            <span>
              {isExporting ? 'Menyiapkan Excel...' : 'Unduh Excel (.xlsx)'}
            </span>
          </button>
        </div>
      </div>

      {sampleCount > 0 && (
        <div className="border-b border-amber-200 bg-amber-50/70 px-5 py-2 text-xs text-amber-900 sm:px-6">
          Ada <strong>{sampleCount} transaksi contoh</strong> di laporan ini sebagai gambaran tampilan. Klik tombol <strong>Hapus Data Contoh</strong> di atas jika ingin memulai dengan data belanja asli Anda.
        </div>
      )}

      {/* Baris Pencarian & Filter */}
      <div className="border-b border-[#DED8CC] bg-[#EFECE3] px-5 py-3.5 sm:px-6">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <label className="mb-1 block text-[11px] font-semibold text-[#57534E]">
              Cari Toko atau Barang
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama toko atau barang..."
                className="h-9 w-full rounded-lg border border-[#C9C2B5] bg-white pr-3 pl-8.5 text-xs text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#0F4C5C] focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold text-[#57534E]">
              Kategori
            </label>
            <select
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as 'SEMUA' | ExpenseCategory)
              }
              className="h-9 w-full rounded-lg border border-[#C9C2B5] bg-white px-3 text-xs text-[#1C1917] focus:border-[#0F4C5C] focus:outline-none"
            >
              <option value="SEMUA">Semua Kategori</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-[#57534E]">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="Dari Tanggal"
              aria-label="Dari Tanggal"
              className="h-9 w-full rounded-lg border border-[#C9C2B5] bg-white px-2.5 text-xs text-[#1C1917] focus:border-[#0F4C5C] focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-[#57534E]">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Sampai Tanggal"
              aria-label="Sampai Tanggal"
              className="h-9 w-full rounded-lg border border-[#C9C2B5] bg-white px-2.5 text-xs text-[#1C1917] focus:border-[#0F4C5C] focus:outline-none"
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-2.5 flex items-center justify-between text-xs text-[#57534E]">
            <span>
              Hasil filter: {filteredTransactions.length} dari {transactions.length} data
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#0F4C5C] hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              Reset filter
            </button>
          </div>
        )}
      </div>

      {/* Tabel Data */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-[#DED8CC] bg-[#FAF8F3] text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
            <tr>
              <th className="w-12 px-5 py-3 text-center">No</th>
              <th className="w-30 px-4 py-3">Tanggal</th>
              <th className="w-48 px-4 py-3">Nama Toko</th>
              <th className="w-40 px-4 py-3">Kategori</th>
              <th className="px-4 py-3">Rincian Barang</th>
              <th className="w-36 px-4 py-3 text-right">Total Harga</th>
              <th className="w-28 px-5 py-3 text-right">Aksi</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#ECE7DD] bg-white">
            {filteredTransactions.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center">
                  <p className="text-xs text-[#78716C]">
                    {transactions.length === 0
                      ? 'Belum ada transaksi di laporan ini. Unggah foto struk di atas untuk mulai mencatat.'
                      : 'Tidak ada transaksi yang sesuai pencarian.'}
                  </p>
                </td>
              </tr>
            ) : (
              filteredTransactions.map((trx, idx) => (
                <tr
                  key={trx.id}
                  className="transition odd:bg-white even:bg-[#FCFBF8] hover:bg-[#F5F2EB]"
                >
                  <td className="px-5 py-3.5 text-center text-[#78716C] tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-[#57534E] tabular-nums">
                    {formatIndonesianDate(trx.date)}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold text-[#1C1917]">{trx.merchant}</p>
                      {isSampleTransaction(trx) && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          Contoh
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#78716C]">
                      {trx.items.length} barang
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${CATEGORY_BADGE_CLASSES[trx.category]}`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: CATEGORY_COLORS[trx.category] }}
                      />
                      {trx.category}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="max-w-xs space-y-0.5 text-[#44403C]">
                      {trx.items.slice(0, 2).map((item) => (
                        <div key={item.id} className="truncate">
                          {item.name}{' '}
                          <span className="text-[#78716C] tabular-nums">
                            ({item.qty} &times; {formatRupiah(item.price)})
                          </span>
                        </div>
                      ))}
                      {trx.items.length > 2 && (
                        <button
                          type="button"
                          onClick={() => onViewDetail(trx)}
                          className="cursor-pointer text-[11px] font-semibold text-[#0F4C5C] underline"
                        >
                          +{trx.items.length - 2} barang lainnya
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-[#1C1917] tabular-nums whitespace-nowrap">
                    {formatRupiah(trx.total)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {confirmDeleteId === trx.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTransaction(trx.id)
                            setConfirmDeleteId(null)
                          }}
                          className="cursor-pointer rounded bg-[#BE123C] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#9F1239]"
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="cursor-pointer rounded border border-[#D6D0C4] bg-white px-2 py-1 text-[11px] text-[#57534E] hover:bg-[#F5F2EB]"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onViewDetail(trx)}
                          title="Lihat struk & rincian"
                          className="cursor-pointer rounded-md p-1.5 text-[#78716C] transition hover:bg-[#E7E3DA] hover:text-[#1C1917]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTransaction(trx)}
                          title="Edit"
                          className="cursor-pointer rounded-md p-1.5 text-[#78716C] transition hover:bg-[#E7E3DA] hover:text-[#1C1917]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(trx.id)}
                          title="Hapus"
                          className="cursor-pointer rounded-md p-1.5 text-[#78716C] transition hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>

          {filteredTransactions.length > 0 && (
            <tfoot className="border-t border-[#DED8CC] bg-[#F5F2EB]">
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-3.5 text-right text-xs font-bold text-[#44403C]"
                >
                  Total Keseluruhan ({filteredTransactions.length} struk)
                </td>
                <td className="px-4 py-3.5 text-right text-sm font-bold text-[#1C1917] tabular-nums whitespace-nowrap">
                  {formatRupiah(grandTotal)}
                </td>
                <td colSpan={1} className="px-5 py-3.5" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  )
}

