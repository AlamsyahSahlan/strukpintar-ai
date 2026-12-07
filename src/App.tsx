import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ExpenseTable } from './components/ExpenseTable'
import { ExtractionForm } from './components/ExtractionForm'
import { HeaderBar } from './components/HeaderBar'
import { ReceiptUploader } from './components/ReceiptUploader'
import { ReportBar } from './components/ReportBar'
import { SummaryCards } from './components/SummaryCards'
import { TransactionDetailModal } from './components/TransactionDetailModal'
import { getSampleReceipts } from './data/sampleReceipts'
import {
  fetchServerApiStatus,
  hasActiveApilogyKeys,
  runBigVisionOcr,
  runWatsonXLlmExtraction,
} from './services/apilogyService'
import {
  createNewReport,
  exportTransactionsToExcel,
  loadReportsFromStorage,
  loadSettingsFromStorage,
  mergeImportedTransactions,
  saveReportsToStorage,
  type StorageSaveStatus,
} from './services/storageAndExportService'
import type {
  AppSettings,
  ExpenseCategory,
  ExpenseReport,
  ProcessingState,
  ReceiptItem,
  SampleReceiptKey,
  ScannedReceiptAttachment,
  ServerApiStatus,
  Transaction,
} from './types/receipt'
import {
  compressImageFileToDataUrl,
  createItemId,
  createTransactionId,
  dataUrlToFile,
  formatRupiah,
  getTodayIsoDate,
  renderReceiptImageDataUrl,
} from './utils/formatters'

const AnalyticsCharts = lazy(() =>
  import('./components/AnalyticsCharts').then((m) => ({
    default: m.AnalyticsCharts,
  })),
)

interface ToastBanner {
  id: number
  type: 'success' | 'info'
  message: string
}

const INITIAL_PROCESSING_STATE: ProcessingState = {
  isProcessing: false,
  ocrStage: 'idle',
  llmStage: 'idle',
  usedFallbackMode: false,
  ocrProviderLabel: 'BigVision OCR',
  llmProviderLabel: 'Telkom LLM / WatsonX',
}

function createBlankItems(): ReceiptItem[] {
  return [{ id: createItemId(), name: '', qty: 1, price: 0 }]
}

export function App() {
  const [initialStore] = useState(() => loadReportsFromStorage())
  const [reports, setReports] = useState<ExpenseReport[]>(initialStore.reports)
  const [activeReportId, setActiveReportId] = useState<string>(
    initialStore.activeReportId,
  )
  const [settings] = useState<AppSettings>(() =>
    loadSettingsFromStorage(),
  )

  const activeReport =
    reports.find((r) => r.id === activeReportId) || reports[0]
  const transactions = activeReport.transactions

  const setTransactions = (
    updater: Transaction[] | ((prev: Transaction[]) => Transaction[]),
  ) => {
    const targetReportId = activeReport.id
    setReports((prevReports) =>
      prevReports.map((rep) => {
        if (rep.id !== targetReportId) return rep
        const nextTransactions =
          typeof updater === 'function' ? updater(rep.transactions) : updater
        return {
          ...rep,
          updatedAt: new Date().toISOString(),
          transactions: nextTransactions,
        }
      }),
    )
  }

  // State Area Kiri (Unggah / Pratinjau Struk & Multi-Nota)
  const [scannedNotas, setScannedNotas] = useState<ScannedReceiptAttachment[]>([])
  const [activeNotaIndex, setActiveNotaIndex] = useState(0)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewFileName, setPreviewFileName] = useState('')
  const [activeSampleKey, setActiveSampleKey] = useState<SampleReceiptKey | null>(null)

  // State Area Kanan (Hasil Pembacaan AI & Formulir Konfirmasi)
  const [processing, setProcessing] = useState<ProcessingState>(INITIAL_PROCESSING_STATE)
  const [rawOcrText, setRawOcrText] = useState('')
  const [merchant, setMerchant] = useState('')
  const [date, setDate] = useState(() => getTodayIsoDate())
  const [category, setCategory] = useState<ExpenseCategory>('Belanja Bulanan')
  const [items, setItems] = useState<ReceiptItem[]>(() => createBlankItems())
  const [total, setTotal] = useState<number>(0)
  const [editingTransactionId, setEditingTransactionId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

  // State Modal & Notifikasi
  const [detailTransaction, setDetailTransaction] = useState<Transaction | null>(null)
  const [toast, setToast] = useState<ToastBanner | null>(null)
  const [scanErrors, setScanErrors] = useState<string[]>([])
  const [storageWarning, setStorageWarning] = useState<StorageSaveStatus>('ok')
  const [serverApiStatus, setServerApiStatus] = useState<ServerApiStatus>({
    hasOcrKey: false,
    hasLlmKey: false,
  })

  const formSectionRef = useRef<HTMLDivElement | null>(null)
  const runningNotasCountRef = useRef(0)
  const runningTotalRef = useRef(0)

  useEffect(() => {
    runningNotasCountRef.current = scannedNotas.length
  }, [scannedNotas.length])

  useEffect(() => {
    runningTotalRef.current = total
  }, [total])

  useEffect(() => {
    let active = true
    fetchServerApiStatus().then((status) => {
      if (active) setServerApiStatus(status)
    })
    return () => {
      active = false
    }
  }, [])

  // Simpan otomatis semua laporan ke penyimpanan browser setiap ada perubahan
  useEffect(() => {
    const status = saveReportsToStorage(reports, activeReport.id)
    const timer = window.setTimeout(() => {
      setStorageWarning(status)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [reports, activeReport.id])

  const showToast = (message: string, type: 'success' | 'info' = 'success') => {
    const id = Date.now()
    setToast({ id, type, message })
    setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current))
    }, 4800)
  }

  /**
   * Menjalankan 2 Tahap Pembacaan AI (BigVision OCR -> WatsonX LLM)
   * Mendukung mode 'replace' (nota pertama) maupun 'append' (tambah nota baru & jumlahkan total otomatis)
   */
  const processReceiptFile = async (
    file: File,
    dataUrlForPreview: string,
    mode: 'replace' | 'append' = 'replace',
    sampleKey: SampleReceiptKey | null = null,
  ) => {
    const samplePreset = sampleKey ? getSampleReceipts()[sampleKey] : undefined

    setProcessing({
      isProcessing: true,
      ocrStage: 'loading',
      llmStage: 'idle',
      usedFallbackMode: false,
      ocrProviderLabel: 'BigVision OCR',
      llmProviderLabel: 'Telkom LLM / WatsonX',
    })

    let ocrResult: Awaited<ReturnType<typeof runBigVisionOcr>>
    let llmResult: Awaited<ReturnType<typeof runWatsonXLlmExtraction>>
    try {
      ocrResult = await runBigVisionOcr(file, settings, samplePreset?.rawOcrText)
      setProcessing((prev) => ({
        ...prev,
        ocrStage: 'done',
        llmStage: 'loading',
        usedFallbackMode: ocrResult.usedFallback,
        fallbackReason: ocrResult.fallbackNotice,
        ocrProviderLabel: ocrResult.providerLabel,
      }))
      llmResult = await runWatsonXLlmExtraction(
        ocrResult.rawText,
        settings,
        ocrResult.usedFallback ? samplePreset?.extracted : undefined,
      )
    } catch (error) {
      console.error('Gagal memproses struk:', error)
      setScanErrors((previous) => [...previous, file.name])
      setProcessing(INITIAL_PROCESSING_STATE)
      return false
    }

    if (mode === 'replace') {
      setEditingTransactionId(null)
    }
    setActiveSampleKey(sampleKey)
    setPreviewUrl(dataUrlForPreview)
    setPreviewFileName(file.name)

    const extracted = llmResult.extracted
    const mappedItems: ReceiptItem[] = extracted.items.map((it) => ({
      id: createItemId(),
      name: it.name,
      qty: it.qty,
      price: it.price,
    }))
    const mappedItemsSum = mappedItems.reduce(
      (sum, it) => sum + Math.max(0, it.qty) * Math.max(0, it.price),
      0,
    )
    const notaTotal = mappedItemsSum > 0 ? mappedItemsSum : extracted.total

    const newNotaAttachment: ScannedReceiptAttachment = {
      id: `nota-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fileName: file.name,
      dataUrl: dataUrlForPreview,
      merchant: extracted.merchant,
      total: notaTotal,
      itemCount: mappedItems.length,
    }

    if (mode === 'append') {
      const nextIndex = runningNotasCountRef.current
      runningNotasCountRef.current = nextIndex + 1
      const nextSum = runningTotalRef.current + notaTotal
      runningTotalRef.current = nextSum

      setScannedNotas((prevNotas) => [...prevNotas, newNotaAttachment])
      setActiveNotaIndex(nextIndex)

      setRawOcrText((prevText) =>
        prevText
          ? `${prevText}\n\n--- NOTA BARU (${file.name}) ---\n${ocrResult.rawText}`
          : ocrResult.rawText,
      )

      setMerchant((prevMerchant) => {
        const cleanPrev = prevMerchant.trim()
        if (!cleanPrev) return extracted.merchant
        if (cleanPrev.toLowerCase().includes(extracted.merchant.toLowerCase())) {
          return cleanPrev
        }
        return `${cleanPrev} & ${extracted.merchant}`
      })

      setItems((prevItems) => {
        const existingFilled = prevItems.filter((it) => it.name.trim().length > 0)
        const combined = [...existingFilled, ...mappedItems]
        return combined.length > 0 ? combined : createBlankItems()
      })

      setTotal(nextSum)
      showToast(
        `Nota "${extracted.merchant}" (+${formatRupiah(notaTotal)}) ditambahkan! Total gabungan menjadi ${formatRupiah(nextSum)}.`,
        'success',
      )
    } else {
      runningNotasCountRef.current = 1
      runningTotalRef.current = notaTotal

      setScannedNotas([newNotaAttachment])
      setActiveNotaIndex(0)
      setRawOcrText(ocrResult.rawText)
      setMerchant(extracted.merchant)
      setDate(extracted.date)
      setCategory(extracted.category)
      setItems(mappedItems.length > 0 ? mappedItems : createBlankItems())
      setTotal(notaTotal)

      showToast(
        `Struk "${extracted.merchant}" (${formatRupiah(notaTotal)}) berhasil dibaca! Klik "+ Tambah Nota Baru" jika masih ada nota lain.`,
        'success',
      )
    }

    const usedFallbackAny = ocrResult.usedFallback || llmResult.usedFallback
    setProcessing({
      isProcessing: false,
      ocrStage: 'done',
      llmStage: 'done',
      usedFallbackMode: usedFallbackAny,
      fallbackReason: ocrResult.fallbackNotice || llmResult.fallbackNotice,
      ocrProviderLabel: ocrResult.providerLabel,
      llmProviderLabel: llmResult.providerLabel,
    })
    return true
  }

  const handleSelectUploadedFiles = async (
    files: File[],
    initialMode: 'replace' | 'append',
  ) => {
    setScanErrors([])
    setProcessing(INITIAL_PROCESSING_STATE)
    let hasProcessedFile = false
    for (const file of files) {
      const currentMode: 'replace' | 'append' = hasProcessedFile ? 'append' : initialMode
      let compressedDataUrl: string
      try {
        compressedDataUrl = await compressImageFileToDataUrl(file)
      } catch (error) {
        console.error('Gagal membuka foto struk:', error)
        setScanErrors((previous) => [...previous, file.name])
        continue
      }
      if (await processReceiptFile(file, compressedDataUrl, currentMode, null)) {
        hasProcessedFile = true
      }
    }
  }

  const handleSelectSampleReceipt = async (
    key: SampleReceiptKey,
    mode: 'replace' | 'append',
  ) => {
    setScanErrors([])
    setProcessing(INITIAL_PROCESSING_STATE)
    const preset = getSampleReceipts()[key]
    const receiptDataUrl = renderReceiptImageDataUrl(preset.visualSpec)
    const generatedFile = dataUrlToFile(receiptDataUrl, preset.filename)
    await processReceiptFile(generatedFile, receiptDataUrl, mode, key)
  }

  const handleSelectNotaIndex = (index: number) => {
    const target = scannedNotas[index]
    if (!target) return
    setActiveNotaIndex(index)
    setPreviewUrl(target.dataUrl)
    setPreviewFileName(target.fileName)
  }

  const resetFormState = () => {
    setScanErrors([])
    setScannedNotas([])
    setActiveNotaIndex(0)
    setPreviewUrl(null)
    setPreviewFileName('')
    setActiveSampleKey(null)
    setEditingTransactionId(null)
    setRawOcrText('')
    setMerchant('')
    setDate(getTodayIsoDate())
    setCategory('Belanja Bulanan')
    setItems(createBlankItems())
    setTotal(0)
    setProcessing(INITIAL_PROCESSING_STATE)
  }

  const handleSaveTransaction = () => {
    setIsSaving(true)
    const cleanedItems = items
      .filter((it) => it.name.trim().length > 0)
      .map((it) => ({
        ...it,
        name: it.name.trim(),
        qty: Math.max(1, it.qty),
        price: Math.max(0, it.price),
      }))

    const allNotaImages =
      scannedNotas.length > 0
        ? scannedNotas.map((n) => n.dataUrl)
        : previewUrl
          ? [previewUrl]
          : undefined

    const newOrUpdatedTx: Transaction = {
      id: editingTransactionId || createTransactionId(),
      merchant: merchant.trim(),
      date,
      category,
      items: cleanedItems,
      total,
      rawOcrText: rawOcrText || undefined,
      receiptImageDataUrl: allNotaImages?.[0] || previewUrl || undefined,
      receiptImages: allNotaImages,
      notaCount: scannedNotas.length > 1 ? scannedNotas.length : 1,
      sourceMode:
        processing.ocrStage === 'done'
          ? processing.usedFallbackMode
            ? 'smart-fallback'
            : 'apilogy'
          : 'manual',
      createdAt: new Date().toISOString(),
    }

    setTransactions((prev) => {
      if (editingTransactionId) {
        return prev.map((t) => (t.id === editingTransactionId ? newOrUpdatedTx : t))
      }
      return [newOrUpdatedTx, ...prev]
    })

    showToast(
      editingTransactionId
        ? `Data transaksi "${newOrUpdatedTx.merchant}" berhasil diperbarui!`
        : `Transaksi "${newOrUpdatedTx.merchant}" berhasil disimpan ke tabel laporan!`,
      'success',
    )

    setIsSaving(false)
    resetFormState()
  }

  const handleEditTransaction = (trx: Transaction) => {
    setEditingTransactionId(trx.id)
    setMerchant(trx.merchant)
    setDate(trx.date)
    setCategory(trx.category)
    const copiedItems = trx.items.map((it) => ({ ...it }))
    const copiedItemsSum = copiedItems.reduce(
      (sum, it) => sum + Math.max(0, it.qty) * Math.max(0, it.price),
      0,
    )
    setItems(copiedItems)
    setTotal(copiedItemsSum > 0 ? copiedItemsSum : trx.total)
    setRawOcrText(trx.rawOcrText || '')
    const imgs =
      trx.receiptImages && trx.receiptImages.length > 0
        ? trx.receiptImages
        : trx.receiptImageDataUrl
          ? [trx.receiptImageDataUrl]
          : []
    setScannedNotas(
      imgs.map((url, idx) => ({
        id: `edit-nota-${idx}`,
        fileName: `Nota ${idx + 1}`,
        dataUrl: url,
        merchant: trx.merchant,
        total: idx === 0 ? trx.total : 0,
        itemCount: trx.items.length,
      })),
    )
    setActiveNotaIndex(0)
    setPreviewUrl(imgs[0] || null)
    setPreviewFileName(`Struk ${trx.merchant}`)
    setActiveSampleKey(null)
    setProcessing(INITIAL_PROCESSING_STATE)
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    showToast(`Data "${trx.merchant}" dimuat ke formulir untuk diedit.`, 'info')
  }

  const handleDeleteTransaction = (id: string) => {
    const target = transactions.find((t) => t.id === id)
    setTransactions((prev) => prev.filter((t) => t.id !== id))
    if (editingTransactionId === id) {
      resetFormState()
    }
    showToast(
      `Transaksi "${target?.merchant || ''}" telah dihapus dari laporan.`,
      'info',
    )
  }

  const handleClearSampleTransactions = () => {
    const removedCount = transactions.filter(
      (t) => t.isSample || t.id.startsWith('seed-'),
    ).length
    if (removedCount === 0) return
    setTransactions((prev) =>
      prev.filter((t) => !t.isSample && !t.id.startsWith('seed-')),
    )
    if (
      editingTransactionId &&
      transactions.some(
        (t) =>
          t.id === editingTransactionId &&
          (t.isSample || t.id.startsWith('seed-')),
      )
    ) {
      resetFormState()
    }
    showToast(`${removedCount} data contoh berhasil dihapus.`, 'success')
  }

  const handleExportExcel = async (list: Transaction[]) => {
    if (isExportingExcel) return
    setIsExportingExcel(true)
    try {
      const { photoCount } = await exportTransactionsToExcel(list, activeReport.name)
      showToast(
        photoCount > 0
          ? `File Excel "${activeReport.name}" berhasil diunduh (termasuk ${photoCount} foto struk)!`
          : `File Excel "${activeReport.name}" berhasil diunduh!`,
        'success',
      )
    } catch {
      showToast('Gagal membuat file Excel. Silakan coba lagi.', 'info')
    } finally {
      setIsExportingExcel(false)
    }
  }

  const handleSelectReport = (reportId: string) => {
    if (reportId === activeReport.id) return
    setActiveReportId(reportId)
    setDetailTransaction(null)
    if (editingTransactionId) resetFormState()
    const target = reports.find((r) => r.id === reportId)
    if (target) {
      showToast(`Membuka laporan "${target.name}".`, 'info')
    }
  }

  const handleCreateEmptyReport = (name: string) => {
    const created = createNewReport(name, [])
    setReports((prev) => [created, ...prev])
    setActiveReportId(created.id)
    setDetailTransaction(null)
    resetFormState()
    showToast(`Laporan baru "${created.name}" berhasil dibuat.`, 'success')
  }

  const handleRenameReport = (reportId: string, nextName: string) => {
    setReports((prev) =>
      prev.map((rep) =>
        rep.id === reportId
          ? { ...rep, name: nextName, updatedAt: new Date().toISOString() }
          : rep,
      ),
    )
    showToast(`Nama laporan diubah menjadi "${nextName}".`, 'success')
  }

  const handleDeleteReport = (reportId: string) => {
    if (reports.length <= 1) return
    const target = reports.find((r) => r.id === reportId)
    const remaining = reports.filter((r) => r.id !== reportId)
    setReports(remaining)
    setActiveReportId(remaining[0].id)
    setDetailTransaction(null)
    if (editingTransactionId) resetFormState()
    showToast(`Laporan "${target?.name || ''}" telah dihapus.`, 'info')
  }

  const handleImportMergeIntoActive = (
    incoming: Transaction[],
    fileName: string,
  ) => {
    const { merged, addedCount, skippedCount } = mergeImportedTransactions(
      transactions,
      incoming,
    )
    setTransactions(merged)
    const skipNote = skippedCount > 0 ? ` (${skippedCount} data sama dilewati)` : ''
    showToast(
      `${addedCount} transaksi dari "${fileName}" ditambahkan ke "${activeReport.name}"${skipNote}.`,
      'success',
    )
  }

  const handleImportAsNewReport = (name: string, incoming: Transaction[]) => {
    const created = createNewReport(name, incoming)
    setReports((prev) => [created, ...prev])
    setActiveReportId(created.id)
    setDetailTransaction(null)
    resetFormState()
    showToast(
      `Laporan baru "${created.name}" dibuat dengan ${incoming.length} transaksi.`,
      'success',
    )
  }

  return (
    <div className="min-h-screen text-[#1C1917]">
      {/* 1. Header / Bilah Atas */}
      <HeaderBar
        isApilogyConnected={hasActiveApilogyKeys(settings, serverApiStatus)}
      />

      {/* Notifikasi Toast Mengambang */}
      {toast && (
        <div className="fixed right-4 bottom-4 z-40 max-w-sm">
          <div className="flex items-center gap-2.5 rounded-xl border border-[#3F3A35] bg-[#1C1917] px-4 py-3 text-xs text-[#FAF8F3] shadow-xl">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2DD4BF]" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            )}
            <p className="font-medium leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 cursor-pointer rounded p-0.5 text-[#A8A29E] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Konten Utama Dashboard Satu Halaman */}
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {/* 1b. Bar Pilih Laporan / Lanjutkan File Lama / Buat Laporan Baru */}
        <ReportBar
          reports={reports}
          activeReport={activeReport}
          onSelectReport={handleSelectReport}
          onCreateEmptyReport={handleCreateEmptyReport}
          onRenameReport={handleRenameReport}
          onDeleteReport={handleDeleteReport}
          onImportMergeIntoActive={handleImportMergeIntoActive}
          onImportAsNewReport={handleImportAsNewReport}
          onImportError={(msg) => showToast(msg, 'info')}
        />

        {/* Peringatan Penyimpanan Browser Penuh */}
        {storageWarning !== 'ok' && (
          <div
            role="alert"
            className={`flex flex-col gap-2.5 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between ${
              storageWarning === 'failed'
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  {storageWarning === 'failed'
                    ? 'Penyimpanan browser penuh — perubahan terakhir tidak tersimpan.'
                    : 'Penyimpanan browser hampir penuh — sebagian foto struk lama dihapus otomatis.'}
                </p>
                <p className="mt-0.5">
                  Data angka pengeluaran tetap dijaga, tetapi segera unduh file Excel sebagai cadangan agar data aman.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {transactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleExportExcel(transactions)}
                  className="h-8 cursor-pointer rounded-lg bg-[#15803D] px-3 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  Unduh Excel Sekarang
                </button>
              )}
              <button
                type="button"
                onClick={() => setStorageWarning('ok')}
                aria-label="Tutup peringatan penyimpanan"
                className="cursor-pointer rounded p-1 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 2. Baris Ringkasan Keuangan */}
        <SummaryCards transactions={transactions} />

        {/* 3 & 4. Area Utama Kiri & Kanan dalam Satu Kontainer Terpadu */}
        {scanErrors.length > 0 && (
          <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <p className="font-semibold">Foto struk tidak berhasil dibaca: {scanErrors.join(', ')}.</p>
            <p>Coba foto ulang dengan lebih jelas atau isi data secara manual. Data dari foto yang gagal tidak ditambahkan.</p>
          </div>
        )}
        <div
          ref={formSectionRef}
          className="grid grid-cols-1 divide-y divide-[#CFC8BC] overflow-hidden rounded-xl border border-[#CFC8BC] bg-white shadow-[0_1px_3px_rgba(28,25,23,0.06)] lg:grid-cols-12 lg:divide-x lg:divide-y-0"
        >
          <div className="lg:col-span-5">
            <ReceiptUploader
              previewUrl={previewUrl}
              previewFileName={previewFileName}
              scannedNotas={scannedNotas}
              activeNotaIndex={activeNotaIndex}
              isScanning={processing.isProcessing}
              scanStageMessage={
                processing.ocrStage === 'loading'
                  ? 'Membaca teks struk...'
                  : processing.llmStage === 'loading'
                    ? 'Merapikan rincian barang...'
                    : ''
              }
              activeSampleKey={activeSampleKey}
              onSelectFiles={handleSelectUploadedFiles}
              onSelectSample={handleSelectSampleReceipt}
              onSelectNotaIndex={handleSelectNotaIndex}
              onClearPreview={resetFormState}
            />
          </div>

          <div className="lg:col-span-7">
            <ExtractionForm
              processing={processing}
              rawOcrText={rawOcrText}
              scannedNotas={scannedNotas}
              merchant={merchant}
              date={date}
              category={category}
              items={items}
              total={total}
              editingTransactionId={editingTransactionId}
              isSaving={isSaving}
              onChangeMerchant={setMerchant}
              onChangeDate={setDate}
              onChangeCategory={setCategory}
              onChangeItems={setItems}
              onChangeTotal={setTotal}
              onSave={handleSaveTransaction}
              onCancelEdit={resetFormState}
            />
          </div>
        </div>

        {/* 5. Bagian Grafik Analisis (Donut Chart & Bar Chart) */}
        <Suspense
          fallback={
            <div className="rounded-xl border border-[#CFC8BC] bg-white p-8 text-center text-xs text-[#78716C]">
              Memuat grafik pengeluaran...
            </div>
          }
        >
          <AnalyticsCharts transactions={transactions} />
        </Suspense>

        {/* 6. Bagian Bawah — Tabel Laporan Pengeluaran & Ekspor Data */}
        <ExpenseTable
          reportName={activeReport.name}
          transactions={transactions}
          isExporting={isExportingExcel}
          onExportExcel={handleExportExcel}
          onViewDetail={(trx) => setDetailTransaction(trx)}
          onEditTransaction={handleEditTransaction}
          onDeleteTransaction={handleDeleteTransaction}
          onClearSampleTransactions={handleClearSampleTransactions}
        />
      </main>

      {/* Footer Ringkas */}
      <footer className="mt-12 border-t border-[#CFC8BC] bg-[#FAF8F3] py-5">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-[#57534E] sm:flex-row sm:px-6 lg:px-8">
          <p className="font-semibold text-[#1C1917]">StrukPintar — Buku Catatan Pengeluaran</p>
          <p className="text-center sm:text-right">
            Data tersimpan di browser perangkat ini. Unduh Excel secara berkala sebagai cadangan.
          </p>
        </div>
      </footer>

      {/* Modal Lihat Detail & Foto Struk */}
      <TransactionDetailModal
        key={detailTransaction?.id ?? 'none'}
        transaction={detailTransaction}
        onClose={() => setDetailTransaction(null)}
        onEdit={handleEditTransaction}
      />
    </div>
  )
}

export default App

