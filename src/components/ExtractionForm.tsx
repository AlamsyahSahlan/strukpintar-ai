import {
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ProcessingState,
  type ReceiptItem,
  type ScannedReceiptAttachment,
} from '../types/receipt'
import {
  createItemId,
  formatNumberDots,
  formatRupiah,
  parseNumberDots,
} from '../utils/formatters'

interface ExtractionFormProps {
  processing: ProcessingState
  rawOcrText: string
  scannedNotas: ScannedReceiptAttachment[]
  merchant: string
  date: string
  category: ExpenseCategory
  items: ReceiptItem[]
  total: number
  editingTransactionId: string | null
  isSaving: boolean
  onChangeMerchant: (val: string) => void
  onChangeDate: (val: string) => void
  onChangeCategory: (val: ExpenseCategory) => void
  onChangeItems: (items: ReceiptItem[]) => void
  onChangeTotal: (val: number) => void
  onSave: () => void
  onCancelEdit: () => void
}

export function ExtractionForm({
  processing,
  rawOcrText,
  scannedNotas,
  merchant,
  date,
  category,
  items,
  total,
  editingTransactionId,
  isSaving,
  onChangeMerchant,
  onChangeDate,
  onChangeCategory,
  onChangeItems,
  onChangeTotal,
  onSave,
  onCancelEdit,
}: ExtractionFormProps) {
  const [isRawTextOpen, setIsRawTextOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const calculatedItemsSubtotal = items.reduce(
    (sum, item) => sum + Math.max(0, item.qty) * Math.max(0, item.price),
    0,
  )

  const handleUpdateItem = (
    id: string,
    field: 'name' | 'qty' | 'price',
    rawValue: string,
  ) => {
    const updated = items.map((item) => {
      if (item.id !== id) return item
      if (field === 'name') {
        return { ...item, name: rawValue }
      }
      if (field === 'price') {
        return { ...item, price: parseNumberDots(rawValue) }
      }
      const num = Math.max(1, parseNumberDots(rawValue) || 1)
      return { ...item, qty: num }
    })
    onChangeItems(updated)
    const nextTotal = updated.reduce((sum, it) => sum + it.qty * it.price, 0)
    onChangeTotal(nextTotal)
  }

  const handleAddItemRow = () => {
    onChangeItems([
      ...items,
      {
        id: createItemId(),
        name: '',
        qty: 1,
        price: 0,
      },
    ])
  }

  const handleRemoveItemRow = (id: string) => {
    if (items.length <= 1) {
      const resetItems = [{ id: createItemId(), name: '', qty: 1, price: 0 }]
      onChangeItems(resetItems)
      onChangeTotal(0)
      return
    }
    const nextItems = items.filter((item) => item.id !== id)
    onChangeItems(nextItems)
    const nextTotal = nextItems.reduce((sum, it) => sum + it.qty * it.price, 0)
    onChangeTotal(nextTotal)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (!merchant.trim()) {
      setFormError('Nama toko atau tempat belanja wajib diisi.')
      return
    }
    if (!date) {
      setFormError('Tanggal belanja wajib diisi.')
      return
    }
    const validItems = items.filter((it) => it.name.trim().length > 0)
    if (validItems.length === 0) {
      setFormError('Isi minimal satu nama barang.')
      return
    }
    if (total <= 0) {
      setFormError('Total belanja harus lebih dari Rp 0.')
      return
    }

    onSave()
  }

  const showScanStatus =
    processing.isProcessing ||
    processing.ocrStage === 'done' ||
    Boolean(rawOcrText)

  return (
    <div className="flex h-full flex-col bg-[#FFFFFF]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAD9B7] bg-[#FDF6E7] px-5 py-3.5 sm:px-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#D97706] text-[11px] font-bold text-white">
              2
            </span>
            <h2 className="text-sm font-bold text-[#1C1917]">
              Rincian Transaksi Belanja
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#6B5B45]">
            Otomatis terisi dari foto struk, atau ketik langsung secara manual.
          </p>
        </div>

        {editingTransactionId && (
          <div className="flex items-center gap-2 rounded-lg border border-[#F6D379] bg-[#FEF3C7] px-2.5 py-1 text-xs font-medium text-[#92400E]">
            <span>Mode Edit</span>
            <button
              type="button"
              onClick={onCancelEdit}
              className="cursor-pointer font-bold underline"
            >
              Batal
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
      {/* Baris Status Pembacaan 2 Tahap (hanya tampil saat ada aktivitas pembacaan struk) */}
      {showScanStatus && (
        <div className="mb-4 rounded-lg border border-[#C6DCE2] bg-[#F1F8FA] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#1C1917]">
              <span className="inline-flex items-center gap-1.5">
                {processing.ocrStage === 'loading' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F4C5C]" />
                ) : processing.ocrStage === 'done' ? (
                  <Check className="h-3.5 w-3.5 text-[#0F4C5C]" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#A8A29E]" />
                )}
                <span>
                  1. Baca teks ({processing.ocrStage === 'done' ? processing.ocrProviderLabel : 'BigVision OCR'})
                </span>
              </span>

              <span className="text-[#BBD6DD]">/</span>

              <span className="inline-flex items-center gap-1.5">
                {processing.llmStage === 'loading' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F4C5C]" />
                ) : processing.llmStage === 'done' ? (
                  <Check className="h-3.5 w-3.5 text-[#0F4C5C]" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#A8A29E]" />
                )}
                <span>
                  2. Rapikan data ({processing.llmStage === 'done' ? processing.llmProviderLabel : 'Telkom LLM / WatsonX'})
                </span>
              </span>
            </div>

            {rawOcrText && (
              <button
                type="button"
                onClick={() => setIsRawTextOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#0F4C5C] hover:underline"
              >
                <span>{isRawTextOpen ? 'Tutup teks asli' : 'Lihat teks asli OCR'}</span>
                {isRawTextOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>

          {processing.usedFallbackMode && !processing.isProcessing && (
            <p className="mt-1.5 text-[11px] text-[#57534E]">
              {processing.fallbackReason || 'Dibaca dengan mode otomatis lokal.'}
            </p>
          )}

          {isRawTextOpen && rawOcrText && (
            <pre className="mt-2.5 max-h-36 overflow-auto rounded-lg border border-[#D6D0C4] bg-white p-2.5 font-mono text-[11px] leading-relaxed text-[#292524] whitespace-pre-wrap">
              {rawOcrText}
            </pre>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4">
        {processing.llmStage === 'done' && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Periksa nama toko, tanggal, barang, dan total dengan struk asli sebelum menyimpan. Hasil pembacaan bisa kurang tepat.
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label className="mb-1 block text-xs font-semibold text-[#44403C]">
              Nama Toko / Tempat Belanja
            </label>
            <input
              type="text"
              value={merchant}
              onChange={(e) => onChangeMerchant(e.target.value)}
              placeholder="Contoh: Indomaret Sudirman"
              className="h-9 w-full rounded-lg border border-[#C9C2B5] bg-[#FAF8F3]/60 px-3 text-sm text-[#1C1917] placeholder:text-[#A8A29E] transition focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-[#44403C]">
              Tanggal
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => onChangeDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#C9C2B5] bg-[#FAF8F3]/60 px-2.5 text-sm text-[#1C1917] transition focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="mb-1 block text-xs font-semibold text-[#44403C]">
              Kategori
            </label>
            <select
              value={category}
              onChange={(e) => onChangeCategory(e.target.value as ExpenseCategory)}
              className="h-9 w-full rounded-lg border border-[#C9C2B5] bg-[#FAF8F3]/60 px-2.5 text-sm text-[#1C1917] transition focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tabel Daftar Barang bergaya nota bersih */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#44403C]">
              Daftar Barang ({items.length})
            </span>
            <button
              type="button"
              onClick={handleAddItemRow}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#0F4C5C] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah baris
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#D6D0C4]">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead className="border-b border-[#D6D0C4] bg-[#F5F2EB] text-[11px] font-semibold text-[#57534E]">
                <tr>
                  <th className="px-3 py-2">Nama Barang</th>
                  <th className="w-18 px-2 py-2 text-center">Qty</th>
                  <th className="w-30 px-2 py-2 text-right">Harga Satuan</th>
                  <th className="w-30 px-3 py-2 text-right">Subtotal</th>
                  <th className="w-9 px-2 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE7DD] bg-white">
                {items.map((item) => {
                  const subtotal = item.qty * item.price
                  return (
                    <tr key={item.id} className="group transition hover:bg-[#FAF8F3]">
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) =>
                            handleUpdateItem(item.id, 'name', e.target.value)
                          }
                          placeholder="Tulis nama barang..."
                          className="h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-xs text-[#1C1917] placeholder:text-[#A8A29E] hover:border-[#D6D0C4] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          min={1}
                          value={item.qty}
                          onChange={(e) =>
                            handleUpdateItem(item.id, 'qty', e.target.value)
                          }
                          className="h-8 w-full rounded-md border border-transparent bg-transparent px-1.5 text-center text-xs text-[#1C1917] tabular-nums hover:border-[#D6D0C4] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatNumberDots(item.price)}
                          onChange={(e) =>
                            handleUpdateItem(item.id, 'price', e.target.value)
                          }
                          className="h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-right text-xs font-medium text-[#1C1917] tabular-nums hover:border-[#D6D0C4] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-1.5 text-right font-semibold text-[#292524] tabular-nums whitespace-nowrap">
                        {formatRupiah(subtotal)}
                      </td>
                      <td className="px-1.5 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(item.id)}
                          title="Hapus baris"
                          className="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-[#A8A29E] transition hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {formError && (
          <p className="text-xs font-medium text-rose-700">{formError}</p>
        )}

        {/* Ringkasan penjumlahan otomatis jika menggabungkan 2 nota atau lebih */}
        {scannedNotas.length > 1 && (
          <div className="rounded-lg border border-[#BBD6DD] bg-[#E6F1F4] px-3.5 py-2.5 text-xs text-[#0F4C5C]">
            <span className="font-semibold">
              Gabungan {scannedNotas.length} Nota:{' '}
            </span>
            <span className="tabular-nums">
              {scannedNotas.map((n) => formatRupiah(n.total)).join(' + ')} ={' '}
              <strong>
                {formatRupiah(
                  scannedNotas.reduce((sum, n) => sum + n.total, 0),
                )}
              </strong>
            </span>
          </div>
        )}

        {/* Baris Bawah: Total Akhir & Tombol Simpan */}
        <div className="mt-auto flex flex-col gap-3 border-t border-[#E5E0D6] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-[#57534E]">Total Akhir:</span>
              <div className="inline-flex items-center rounded-lg border border-[#EAB308]/80 bg-[#FFFBEB] px-3 py-1.5 transition focus-within:border-[#D97706] focus-within:bg-white">
                <span className="mr-1.5 text-xs font-bold text-[#B45309]">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatNumberDots(total)}
                  onChange={(e) => onChangeTotal(parseNumberDots(e.target.value))}
                  className="w-32 bg-transparent text-right text-[15px] font-bold text-[#1C1917] tabular-nums focus:outline-none"
                />
              </div>
            </div>
            {calculatedItemsSubtotal !== total && calculatedItemsSubtotal > 0 && (
              <button
                type="button"
                onClick={() => onChangeTotal(calculatedItemsSubtotal)}
                className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#C2410C] underline"
              >
                <RotateCcw className="h-3 w-3" />
                Hitung dari rincian ({formatRupiah(calculatedItemsSubtotal)})
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={processing.isProcessing || isSaving}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#059669] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            <span>
              {editingTransactionId
                ? 'Simpan Perubahan'
                : 'Simpan ke Laporan'}
            </span>
          </button>
        </div>
      </form>
      </div>
    </div>
  )
}

