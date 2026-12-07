import { Pencil, Receipt, X } from 'lucide-react'
import { useState } from 'react'
import type { Transaction } from '../types/receipt'
import {
  CATEGORY_COLORS,
  formatIndonesianDate,
  formatRupiah,
} from '../utils/formatters'

interface TransactionDetailModalProps {
  transaction: Transaction | null
  onClose: () => void
  onEdit: (transaction: Transaction) => void
}

export function TransactionDetailModal({
  transaction,
  onClose,
  onEdit,
}: TransactionDetailModalProps) {
  const [selectedImgIdx, setSelectedImgIdx] = useState(0)

  if (!transaction) return null

  const allImages =
    transaction.receiptImages && transaction.receiptImages.length > 0
      ? transaction.receiptImages
      : transaction.receiptImageDataUrl
        ? [transaction.receiptImageDataUrl]
        : []

  const safeImgIdx = selectedImgIdx < allImages.length ? selectedImgIdx : 0
  const currentImage = allImages[safeImgIdx] || null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#CFC8BC] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E5E0D6] bg-[#F5F2EB] px-6 py-4">
          <div>
            <h3 className="text-[15px] font-semibold text-[#0F172A]">
              Rincian Struk Belanja
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {transaction.merchant} &bull; {formatIndonesianDate(transaction.date)}
              {allImages.length > 1 ? ` • Gabungan ${allImages.length} nota` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="mb-2 text-xs font-medium text-slate-500">
              Bukti Struk {allImages.length > 1 ? `(${allImages.length} Nota)` : ''}
            </p>
            {currentImage ? (
              <div className="space-y-2">
                <div className="flex items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-950 p-3">
                  <img
                    src={currentImage}
                    alt={`Struk ${transaction.merchant}`}
                    className="max-h-96 w-auto rounded object-contain"
                  />
                </div>
                {allImages.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {allImages.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedImgIdx(idx)}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          idx === safeImgIdx
                            ? 'border-[#0F4C5C] bg-[#E6F1F4] text-[#0F4C5C]'
                            : 'border-[#D6D0C4] bg-white text-[#57534E] hover:bg-[#F5F2EB]'
                        }`}
                      >
                        Nota {idx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-56 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-400">
                <Receipt className="mb-2 h-6 w-6 text-slate-300" />
                Tidak ada gambar struk
              </div>
            )}
          </div>

          <div className="flex flex-col gap-4 md:col-span-7">
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 text-xs">
              <div>
                <span className="text-slate-400">Kategori</span>
                <p className="mt-1 flex items-center gap-1.5 font-medium text-[#0F172A]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: CATEGORY_COLORS[transaction.category] }}
                  />
                  {transaction.category}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-medium text-slate-500">
                Daftar Barang ({transaction.items.length})
              </p>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Barang</th>
                      <th className="px-2 py-2 text-center">Qty</th>
                      <th className="px-2 py-2 text-right">Harga</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transaction.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 text-[#0F172A]">{item.name}</td>
                        <td className="px-2 py-2 text-center text-slate-600 tabular-nums">
                          {item.qty}
                        </td>
                        <td className="px-2 py-2 text-right text-slate-600 tabular-nums">
                          {formatRupiah(item.price)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-[#0F172A] tabular-nums">
                          {formatRupiah(item.qty * item.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-slate-200 bg-slate-50">
                    <tr>
                      <td
                        colSpan={3}
                        className="px-3 py-2.5 text-right font-semibold text-slate-600"
                      >
                        Total Akhir
                      </td>
                      <td className="px-3 py-2.5 text-right text-sm font-bold text-[#0F172A] tabular-nums">
                        {formatRupiah(transaction.total)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {transaction.rawOcrText && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-500">
                  Teks Asli Struk (OCR)
                </p>
                <pre className="max-h-28 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-700 whitespace-pre-wrap">
                  {transaction.rawOcrText}
                </pre>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-6 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onEdit(transaction)
                onClose()
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-3.5 w-3.5 text-slate-500" />
              Edit
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 cursor-pointer rounded-lg bg-[#0F4C5C] px-4 text-xs font-semibold text-white hover:bg-[#0B3B48]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

