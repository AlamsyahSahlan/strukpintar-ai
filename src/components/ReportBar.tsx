import {
  Check,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { importTransactionsFromSpreadsheetFile } from '../services/storageAndExportService'
import type { ExpenseReport, Transaction } from '../types/receipt'
import { formatRupiah } from '../utils/formatters'

interface PendingImportData {
  fileName: string
  suggestedName: string
  transactions: Transaction[]
}

interface ReportBarProps {
  reports: ExpenseReport[]
  activeReport: ExpenseReport
  onSelectReport: (reportId: string) => void
  onCreateEmptyReport: (name: string) => void
  onRenameReport: (reportId: string, nextName: string) => void
  onDeleteReport: (reportId: string) => void
  onImportMergeIntoActive: (transactions: Transaction[], fileName: string) => void
  onImportAsNewReport: (name: string, transactions: Transaction[]) => void
  onImportError: (message: string) => void
}

export function ReportBar({
  reports,
  activeReport,
  onSelectReport,
  onCreateEmptyReport,
  onRenameReport,
  onDeleteReport,
  onImportMergeIntoActive,
  onImportAsNewReport,
  onImportError,
}: ReportBarProps) {
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const [isNewModalOpen, setIsNewModalOpen] = useState(false)
  const [newReportName, setNewReportName] = useState('')

  const [pendingImport, setPendingImport] = useState<PendingImportData | null>(null)
  const [importNewName, setImportNewName] = useState('')
  const [isReadingFile, setIsReadingFile] = useState(false)

  const importInputRef = useRef<HTMLInputElement | null>(null)

  const startRename = () => {
    setRenameDraft(activeReport.name)
    setConfirmDelete(false)
    setIsRenaming(true)
  }

  const submitRename = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = renameDraft.trim()
    if (trimmed) {
      onRenameReport(activeReport.id, trimmed)
    }
    setIsRenaming(false)
  }

  const handleOpenNewModal = () => {
    setNewReportName('')
    setIsNewModalOpen(true)
  }

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = newReportName.trim()
    if (!trimmed) return
    onCreateEmptyReport(trimmed)
    setIsNewModalOpen(false)
    setNewReportName('')
  }

  const handleImportFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setIsReadingFile(true)
    try {
      const result = await importTransactionsFromSpreadsheetFile(file)
      setPendingImport({
        fileName: file.name,
        suggestedName: result.suggestedName,
        transactions: result.transactions,
      })
      setImportNewName(result.suggestedName)
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'File gagal dibaca. Gunakan file Excel (.xlsx atau .xls).'
      onImportError(msg)
    } finally {
      setIsReadingFile(false)
    }
  }

  const importedTotalAmount = pendingImport
    ? pendingImport.transactions.reduce((sum, t) => sum + t.total, 0)
    : 0

  return (
    <>
      <section
        aria-label="Pilih atau Buat Laporan"
        className="flex flex-col gap-3 rounded-xl border border-[#CFC8BC] bg-[#FAF8F3] px-4 py-3.5 shadow-[0_1px_3px_rgba(28,25,23,0.06)] sm:flex-row sm:items-center sm:justify-between sm:px-5"
      >
        {/* Kiri: Pilih laporan yang ingin dilanjutkan */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#57534E]">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E6F1F4] text-[#0F4C5C]">
              <FolderOpen className="h-3.5 w-3.5" />
            </span>
            <span>Buku Laporan:</span>
          </div>

          {isRenaming ? (
            <form onSubmit={submitRename} className="inline-flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                className="h-9 w-52 rounded-lg border border-[#0F4C5C] bg-white px-3 text-xs font-medium text-[#1C1917] focus:outline-none"
              />
              <button
                type="submit"
                title="Simpan nama"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-[#0F4C5C] text-white hover:bg-[#0B3B48]"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsRenaming(false)}
                title="Batal"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#D6D0C4] bg-white text-[#57534E] hover:bg-[#F0ECE3]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Pilih laporan pengeluaran"
                value={activeReport.id}
                onChange={(e) => {
                  setConfirmDelete(false)
                  onSelectReport(e.target.value)
                }}
                className="h-9 max-w-[260px] cursor-pointer rounded-lg border border-[#C9C2B5] bg-white px-3 text-xs font-semibold text-[#1C1917] transition focus:border-[#0F4C5C] focus:outline-none"
              >
                {reports.map((rep) => (
                  <option key={rep.id} value={rep.id}>
                    {rep.name} ({rep.transactions.length} transaksi)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={startRename}
                title="Ubah nama laporan"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#D6D0C4] bg-white text-[#57534E] transition hover:border-[#0F4C5C] hover:text-[#0F4C5C]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>

              {reports.length > 1 &&
                (confirmDelete ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteReport(activeReport.id)
                        setConfirmDelete(false)
                      }}
                      className="h-8 cursor-pointer rounded-lg bg-[#BE123C] px-2.5 text-[11px] font-semibold text-white hover:bg-[#9F1239]"
                    >
                      Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="h-8 cursor-pointer rounded-lg border border-[#D6D0C4] bg-white px-2.5 text-[11px] text-[#57534E] hover:bg-[#F0ECE3]"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    title="Hapus laporan ini"
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#D6D0C4] bg-white text-[#78716C] transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ))}
            </div>
          )}
        </div>

        {/* Kanan: Buka file Excel lama atau Buat Laporan Baru */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleImportFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={isReadingFile}
            onClick={() => importInputRef.current?.click()}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#B8D8C6] bg-[#F2FBF6] px-3.5 text-xs font-semibold text-[#166534] transition hover:border-[#15803D] hover:bg-[#DCFCE7] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5 text-[#15803D]" />
            <span>{isReadingFile ? 'Membaca file...' : 'Buka File Excel'}</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewModal}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#C2410C] px-4 text-xs font-semibold text-[#FAF8F3] shadow-xs transition hover:bg-[#9A3412]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Buat Laporan Baru</span>
          </button>
        </div>
      </section>

      {/* Modal Buat Laporan Baru */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#CFC8BC] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D6] bg-[#F5F2EB] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#1C1917]">
                Buat Laporan Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-[#78716C] hover:bg-[#E7E3DA] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#44403C]">
                  Nama Laporan
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newReportName}
                  onChange={(e) => setNewReportName(e.target.value)}
                  placeholder="Contoh: Belanja Desember atau Acara Kantor"
                  className="h-10 w-full rounded-lg border border-[#C9C2B5] bg-white px-3 text-xs text-[#1C1917] placeholder:text-[#A8A29E] focus:border-[#0F4C5C] focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-[#78716C]">
                  Laporan baru dimulai dari kosong. Laporan lama tetap tersimpan dan bisa dibuka lagi kapan saja.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="h-9 cursor-pointer rounded-lg border border-[#D6D0C4] px-3.5 text-xs font-medium text-[#57534E] hover:bg-[#F5F2EB]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!newReportName.trim()}
                  className="h-9 cursor-pointer rounded-lg bg-[#0F4C5C] px-4 text-xs font-semibold text-white hover:bg-[#0B3B48] disabled:opacity-50"
                >
                  Buat Laporan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pilihan Impor File Excel: Lanjutkan atau Buat Laporan Baru */}
      {pendingImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#CFC8BC] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D6] bg-[#F5F2EB] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#1C1917]">
                Pilih Cara Membuka File
              </h3>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="cursor-pointer rounded-lg p-1 text-[#78716C] hover:bg-[#E7E3DA] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="rounded-lg border border-[#D6D0C4] bg-[#FAF8F3] px-3.5 py-2.5 text-xs">
                <p className="truncate font-semibold text-[#1C1917]">
                  {pendingImport.fileName}
                </p>
                <p className="mt-0.5 text-[#57534E]">
                  Ditemukan <strong>{pendingImport.transactions.length} transaksi</strong> (total{' '}
                  <strong>{formatRupiah(importedTotalAmount)}</strong>)
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#44403C]">
                  Nama jika dibuka sebagai laporan baru
                </label>
                <input
                  type="text"
                  value={importNewName}
                  onChange={(e) => setImportNewName(e.target.value)}
                  placeholder="Nama laporan baru"
                  className="h-10 w-full rounded-lg border border-[#C9C2B5] bg-white px-3 text-xs text-[#1C1917] focus:border-[#0F4C5C] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onImportMergeIntoActive(
                      pendingImport.transactions,
                      pendingImport.fileName,
                    )
                    setPendingImport(null)
                  }}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0F4C5C] px-4 text-xs font-semibold text-white transition hover:bg-[#0B3B48]"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>Lanjutkan di &ldquo;{activeReport.name}&rdquo;</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onImportAsNewReport(
                      importNewName.trim() || pendingImport.suggestedName,
                      pendingImport.transactions,
                    )
                    setPendingImport(null)
                  }}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#C9C2B5] bg-white px-4 text-xs font-semibold text-[#1C1917] transition hover:border-[#0F4C5C] hover:bg-[#F5F2EB]"
                >
                  <FolderPlus className="h-4 w-4 text-[#0F4C5C]" />
                  <span>Buat sebagai Laporan Baru</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
