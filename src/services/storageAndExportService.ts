import type * as XLSXType from 'xlsx'
import { buildInitialSeedTransactions } from '../data/sampleReceipts'
import {
  EXPENSE_CATEGORIES,
  type AppSettings,
  type ExpenseCategory,
  type ExpenseReport,
  type ReceiptItem,
  type Transaction,
} from '../types/receipt'
import {
  createItemId,
  createTransactionId,
  formatIndonesianDate,
  getTodayIsoDate,
} from '../utils/formatters'

const TRANSACTIONS_STORAGE_KEY = 'strukpintar_transactions_v1'
const REPORTS_STORAGE_KEY = 'strukpintar_reports_v1'
const ACTIVE_REPORT_ID_KEY = 'strukpintar_active_report_id_v1'
const SETTINGS_STORAGE_KEY = 'strukpintar_settings_v1'

export type StorageSaveStatus = 'ok' | 'trimmed-images' | 'failed'

export const DEFAULT_APP_SETTINGS: AppSettings = {
  apilogyOcrKey: '',
  apilogyLlmKey: '',
}

export function createReportId(): string {
  return `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function createNewReport(
  name: string,
  initialTransactions: Transaction[] = [],
): ExpenseReport {
  const now = new Date().toISOString()
  return {
    id: createReportId(),
    name: name.trim() || 'Laporan Baru',
    createdAt: now,
    updatedAt: now,
    transactions: initialTransactions,
  }
}

export function loadReportsFromStorage(): {
  reports: ExpenseReport[]
  activeReportId: string
} {
  try {
    const rawReports = localStorage.getItem(REPORTS_STORAGE_KEY)
    if (rawReports) {
      const parsed = JSON.parse(rawReports) as unknown
      if (Array.isArray(parsed) && parsed.length > 0) {
        const validReports = parsed.filter(
          (r): r is ExpenseReport =>
            Boolean(r && typeof r === 'object' && 'id' in r && 'name' in r && Array.isArray((r as ExpenseReport).transactions)),
        )
        if (validReports.length > 0) {
          const savedActiveId = localStorage.getItem(ACTIVE_REPORT_ID_KEY)
          const activeExists = validReports.some((r) => r.id === savedActiveId)
          return {
            reports: validReports,
            activeReportId: activeExists && savedActiveId ? savedActiveId : validReports[0].id,
          }
        }
      }
    }
  } catch {
    // Lanjut ke migrasi / data awal
  }

  // Migrasi otomatis dari penyimpanan lama jika sudah ada
  const legacyTransactions = loadTransactionsFromStorage()
  const defaultReport = createNewReport('Laporan Utama', legacyTransactions)
  saveReportsToStorage([defaultReport], defaultReport.id)
  return {
    reports: [defaultReport],
    activeReportId: defaultReport.id,
  }
}

export function saveReportsToStorage(
  reports: ExpenseReport[],
  activeReportId: string,
): StorageSaveStatus {
  try {
    localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(reports))
    localStorage.setItem(ACTIVE_REPORT_ID_KEY, activeReportId)
    return 'ok'
  } catch {
    // Jika penyimpanan browser penuh karena foto struk, pangkas foto pada transaksi lama terlebih dahulu
    const trimmedOld = reports.map((report) => ({
      ...report,
      transactions: report.transactions.map((t, index) =>
        index > 5
          ? { ...t, receiptImageDataUrl: undefined, receiptImages: undefined }
          : t,
      ),
    }))
    try {
      localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(trimmedOld))
      localStorage.setItem(ACTIVE_REPORT_ID_KEY, activeReportId)
      return 'trimmed-images'
    } catch {
      // Coba simpan ulang tanpa semua foto agar angka pengeluaran tetap selamat
      const trimmedAllImages = reports.map((report) => ({
        ...report,
        transactions: report.transactions.map((t) => ({
          ...t,
          receiptImageDataUrl: undefined,
          receiptImages: undefined,
        })),
      }))
      try {
        localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(trimmedAllImages))
        localStorage.setItem(ACTIVE_REPORT_ID_KEY, activeReportId)
        return 'trimmed-images'
      } catch {
        return 'failed'
      }
    }
  }
}

export function loadTransactionsFromStorage(): Transaction[] {
  try {
    const raw = localStorage.getItem(TRANSACTIONS_STORAGE_KEY)
    if (!raw) {
      const seed = buildInitialSeedTransactions()
      saveTransactionsToStorage(seed)
      return seed
    }
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) {
      const seed = buildInitialSeedTransactions()
      saveTransactionsToStorage(seed)
      return seed
    }
    return parsed as Transaction[]
  } catch {
    return buildInitialSeedTransactions()
  }
}

export function saveTransactionsToStorage(transactions: Transaction[]): void {
  try {
    localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(transactions))
  } catch {
    // Jika localStorage penuh karena gambar resolusi besar, simpan ulang dengan menjaga gambar terbaru saja
    const trimmed = transactions.map((t, index) =>
      index > 12 ? { ...t, receiptImageDataUrl: undefined, receiptImages: undefined } : t,
    )
    try {
      localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(trimmed))
    } catch {
      // Abaikan jika browser memblokir storage dalam mode privat ketat
    }
  }
}

export function resetToInitialSeedTransactions(): Transaction[] {
  const seed = buildInitialSeedTransactions()
  saveTransactionsToStorage(seed)
  return seed
}

export function loadSettingsFromStorage(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_APP_SETTINGS
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    return {
      apilogyOcrKey: parsed.apilogyOcrKey ?? '',
      apilogyLlmKey: parsed.apilogyLlmKey ?? '',
    }
  } catch {
    return DEFAULT_APP_SETTINGS
  }
}

export function saveSettingsToStorage(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Abaikan jika storage penuh/diblokir
  }
}

function sanitizeFileSlug(name?: string): string {
  if (!name) return ''
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40)
  return cleaned ? `${cleaned}_` : ''
}

function formatExcelTransactionCode(index: number): string {
  return `TRX-${String(index + 1).padStart(3, '0')}`
}

/**
 * Menyusun workbook Excel (.xlsx) dengan 3 lembar kerja rapi:
 * 1. Laporan Pengeluaran (dengan Kode Transaksi, baris barang rapi per baris, rumus SUM, AutoFilter)
 * 2. Rincian Per Barang (terhubung Kode Transaksi, rumus Qty * Harga, rumus SUM, catatan selisih jika ada)
 * 3. Ringkasan Kategori (rumus COUNTIF, SUMIF, dan Persentase otomatis)
 */
export function buildTransactionsWorkbook(
  XLSX: typeof XLSXType,
  transactions: Transaction[],
  reportName?: string,
): XLSXType.WorkBook {
  const workbook = XLSX.utils.book_new()
  const cleanReportName = (reportName || 'Laporan Pengeluaran').trim()
  const downloadDateLabel = formatIndonesianDate(getTodayIsoDate())
  const idNumberFormatter = new Intl.NumberFormat('id-ID')

  // ==================== SHEET 1: Laporan Pengeluaran ====================
  const sheet1Headers = [
    'No',
    'Kode Transaksi',
    'Tanggal',
    'Nama Toko',
    'Kategori',
    'Jumlah Item',
    'Daftar Barang',
    'Total Harga (Rp)',
  ]

  const sheet1Rows: Array<Array<string | number>> = transactions.map((trx, idx) => {
    const trxCode = formatExcelTransactionCode(idx)
    const itemsSummary = trx.items
      .map(
        (it) =>
          `• ${it.name} (${it.qty} x Rp ${idNumberFormatter.format(it.price)})`,
      )
      .join('\n')
    return [
      idx + 1,
      trxCode,
      formatIndonesianDate(trx.date),
      trx.merchant,
      trx.category,
      trx.items.length,
      itemsSummary,
      trx.total,
    ]
  })

  const grandTotal = transactions.reduce((sum, t) => sum + t.total, 0)
  const totalItemEntries = transactions.reduce((sum, t) => sum + t.items.length, 0)

  const sheet1Data: Array<Array<string | number>> = [
    [`LAPORAN PENGELUARAN — ${cleanReportName}`],
    [`Tanggal Unduh: ${downloadDateLabel}  |  Jumlah Transaksi: ${transactions.length} struk`],
    [],
    sheet1Headers,
    ...sheet1Rows,
  ]

  const firstDataRow1 = 5
  const lastDataRow1 = firstDataRow1 + transactions.length - 1
  const totalRowIndex1 = sheet1Data.length + 1 // 1-based Excel row index

  sheet1Data.push([
    '',
    '',
    '',
    '',
    'TOTAL PENGELUARAN',
    totalItemEntries,
    `${transactions.length} transaksi`,
    grandTotal,
  ])

  const wsLaporan = XLSX.utils.aoa_to_sheet(sheet1Data)
  wsLaporan['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },
  ]

  if (transactions.length > 0) {
    for (let r = firstDataRow1; r <= lastDataRow1; r++) {
      const qtyCell = wsLaporan[`F${r}`]
      if (qtyCell) qtyCell.z = '#,##0'
      const totalCell = wsLaporan[`H${r}`]
      if (totalCell) totalCell.z = '#,##0'
    }

    wsLaporan[`F${totalRowIndex1}`] = {
      t: 'n',
      f: `SUM(F${firstDataRow1}:F${lastDataRow1})`,
      v: totalItemEntries,
      z: '#,##0',
    }
    wsLaporan[`H${totalRowIndex1}`] = {
      t: 'n',
      f: `SUM(H${firstDataRow1}:H${lastDataRow1})`,
      v: grandTotal,
      z: '#,##0',
    }
    wsLaporan['!autofilter'] = { ref: `A4:H${lastDataRow1}` }
  }

  wsLaporan['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 15 },
    { wch: 30 },
    { wch: 22 },
    { wch: 13 },
    { wch: 52 },
    { wch: 20 },
  ]

  // Atur tinggi baris sesuai jumlah barang di setiap transaksi supaya teks tidak terpotong
  wsLaporan['!rows'] = [
    { hpt: 28 },
    { hpt: 20 },
    { hpt: 10 },
    { hpt: 26 },
    ...transactions.map((trx) => ({
      hpt: Math.max(24, Math.min(260, trx.items.length * 16 + 10)),
    })),
    { hpt: 26 },
  ]

  XLSX.utils.book_append_sheet(workbook, wsLaporan, 'Laporan Pengeluaran')

  // ==================== SHEET 2: Rincian Per Barang ====================
  const sheet2Headers = [
    'No',
    'Kode Transaksi',
    'Tanggal',
    'Nama Toko',
    'Kategori',
    'Nama Barang',
    'Jumlah (Qty)',
    'Harga Satuan (Rp)',
    'Subtotal (Rp)',
  ]

  const sheet2Rows: Array<Array<string | number>> = []
  let itemCounter = 1
  transactions.forEach((trx, idx) => {
    const trxCode = formatExcelTransactionCode(idx)
    for (const item of trx.items) {
      sheet2Rows.push([
        itemCounter++,
        trxCode,
        formatIndonesianDate(trx.date),
        trx.merchant,
        trx.category,
        item.name,
        item.qty,
        item.price,
        item.qty * item.price,
      ])
    }
  })

  const totalQtyAll = sheet2Rows.reduce((sum, row) => sum + Number(row[6] || 0), 0)
  const itemsGrandTotal = sheet2Rows.reduce((sum, row) => sum + Number(row[8] || 0), 0)

  const sheet2Data: Array<Array<string | number>> = [
    [`RINCIAN PER BARANG — ${cleanReportName}`],
    ['Setiap baris terhubung dengan Kode Transaksi di lembar Laporan Pengeluaran'],
    [],
    sheet2Headers,
    ...sheet2Rows,
  ]

  const firstDataRow2 = 5
  const lastDataRow2 = firstDataRow2 + sheet2Rows.length - 1
  const totalRowIndex2 = sheet2Data.length + 1

  sheet2Data.push([
    '',
    '',
    '',
    '',
    '',
    'TOTAL RINCIAN BARANG',
    totalQtyAll,
    '',
    itemsGrandTotal,
  ])

  const totalAdjustment = grandTotal - itemsGrandTotal
  if (sheet2Rows.length > 0 && totalAdjustment !== 0) {
    sheet2Data.push([
      '',
      '',
      '',
      '',
      '',
      'Selisih Diskon / Pajak / Penyesuaian Struk',
      '',
      '',
      totalAdjustment,
    ])
    sheet2Data.push([
      '',
      '',
      '',
      '',
      '',
      'TOTAL AKHIR SESUAI STRUK',
      '',
      '',
      grandTotal,
    ])
  }

  const wsRincian = XLSX.utils.aoa_to_sheet(sheet2Data)
  wsRincian['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
  ]

  if (sheet2Rows.length > 0) {
    for (let r = firstDataRow2; r <= lastDataRow2; r++) {
      const qtyCell = wsRincian[`G${r}`]
      if (qtyCell) qtyCell.z = '#,##0'

      const priceCell = wsRincian[`H${r}`]
      if (priceCell) priceCell.z = '#,##0'

      const rowData = sheet2Rows[r - firstDataRow2]
      const qtyVal = Number(rowData[6] || 1)
      const priceVal = Number(rowData[7] || 0)
      wsRincian[`I${r}`] = {
        t: 'n',
        f: `G${r}*H${r}`,
        v: qtyVal * priceVal,
        z: '#,##0',
      }
    }

    wsRincian[`G${totalRowIndex2}`] = {
      t: 'n',
      f: `SUM(G${firstDataRow2}:G${lastDataRow2})`,
      v: totalQtyAll,
      z: '#,##0',
    }
    wsRincian[`I${totalRowIndex2}`] = {
      t: 'n',
      f: `SUM(I${firstDataRow2}:I${lastDataRow2})`,
      v: itemsGrandTotal,
      z: '#,##0',
    }

    if (totalAdjustment !== 0) {
      const adjRow = totalRowIndex2 + 1
      const finalRow = totalRowIndex2 + 2
      const adjCell = wsRincian[`I${adjRow}`]
      if (adjCell) adjCell.z = '#,##0'
      wsRincian[`I${finalRow}`] = {
        t: 'n',
        f: `I${totalRowIndex2}+I${adjRow}`,
        v: grandTotal,
        z: '#,##0',
      }
    }

    wsRincian['!autofilter'] = { ref: `A4:I${lastDataRow2}` }
  }

  wsRincian['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 15 },
    { wch: 28 },
    { wch: 20 },
    { wch: 36 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
  ]

  wsRincian['!rows'] = [
    { hpt: 28 },
    { hpt: 20 },
    { hpt: 10 },
    { hpt: 26 },
    ...sheet2Rows.map(() => ({ hpt: 22 })),
    { hpt: 26 },
    ...(sheet2Rows.length > 0 && totalAdjustment !== 0
      ? [{ hpt: 22 }, { hpt: 26 }]
      : []),
  ]

  XLSX.utils.book_append_sheet(workbook, wsRincian, 'Rincian Per Barang')

  // ==================== SHEET 3: Ringkasan Kategori ====================
  const categoryStats = EXPENSE_CATEGORIES.map((cat) => {
    const matching = transactions.filter((t) => t.category === cat)
    const totalAmount = matching.reduce((sum, t) => sum + t.total, 0)
    return { category: cat, count: matching.length, total: totalAmount }
  })
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.total - a.total)

  const sheet3Headers = [
    'Kategori',
    'Jumlah Transaksi',
    'Total Pengeluaran (Rp)',
    'Persentase',
  ]

  const sheet3Data: Array<Array<string | number>> = [
    [`RINGKASAN PER KATEGORI — ${cleanReportName}`],
    ['Dihitung otomatis dari lembar Laporan Pengeluaran'],
    [],
    sheet3Headers,
    ...categoryStats.map((entry) => [
      entry.category,
      entry.count,
      entry.total,
      grandTotal > 0 ? entry.total / grandTotal : 0,
    ]),
  ]

  const firstDataRow3 = 5
  const lastDataRow3 = firstDataRow3 + categoryStats.length - 1
  const totalRowIndex3 = sheet3Data.length + 1

  sheet3Data.push([
    'TOTAL',
    transactions.length,
    grandTotal,
    transactions.length > 0 ? 1 : 0,
  ])

  const wsKategori = XLSX.utils.aoa_to_sheet(sheet3Data)
  wsKategori['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
  ]

  if (categoryStats.length > 0 && transactions.length > 0) {
    for (let r = firstDataRow3; r <= lastDataRow3; r++) {
      const stat = categoryStats[r - firstDataRow3]
      wsKategori[`B${r}`] = {
        t: 'n',
        f: `COUNTIF('Laporan Pengeluaran'!$E$${firstDataRow1}:$E$${lastDataRow1},A${r})`,
        v: stat.count,
        z: '#,##0',
      }
      wsKategori[`C${r}`] = {
        t: 'n',
        f: `SUMIF('Laporan Pengeluaran'!$E$${firstDataRow1}:$E$${lastDataRow1},A${r},'Laporan Pengeluaran'!$H$${firstDataRow1}:$H$${lastDataRow1})`,
        v: stat.total,
        z: '#,##0',
      }
      wsKategori[`D${r}`] = {
        t: 'n',
        f: `IF($C$${totalRowIndex3}=0,0,C${r}/$C$${totalRowIndex3})`,
        v: grandTotal > 0 ? stat.total / grandTotal : 0,
        z: '0.0%',
      }
    }

    wsKategori[`B${totalRowIndex3}`] = {
      t: 'n',
      f: `SUM(B${firstDataRow3}:B${lastDataRow3})`,
      v: transactions.length,
      z: '#,##0',
    }
    wsKategori[`C${totalRowIndex3}`] = {
      t: 'n',
      f: `SUM(C${firstDataRow3}:C${lastDataRow3})`,
      v: grandTotal,
      z: '#,##0',
    }
    wsKategori[`D${totalRowIndex3}`] = {
      t: 'n',
      f: `IF(C${totalRowIndex3}=0,0,SUM(D${firstDataRow3}:D${lastDataRow3}))`,
      v: 1,
      z: '0.0%',
    }
  }

  wsKategori['!cols'] = [
    { wch: 24 },
    { wch: 18 },
    { wch: 24 },
    { wch: 14 },
  ]
  wsKategori['!rows'] = [
    { hpt: 28 },
    { hpt: 20 },
    { hpt: 10 },
    { hpt: 26 },
    ...categoryStats.map(() => ({ hpt: 22 })),
    { hpt: 26 },
  ]

  XLSX.utils.book_append_sheet(workbook, wsKategori, 'Ringkasan Kategori')

  return workbook
}

/**
 * Ekspor Microsoft Excel (.xlsx) asli dengan 3 Lembar Kerja & Rumus Excel
 */
export async function exportTransactionsToExcel(
  transactions: Transaction[],
  reportName?: string,
): Promise<void> {
  const XLSX = await import('xlsx')
  const workbook = buildTransactionsWorkbook(XLSX, transactions, reportName)
  const slug = sanitizeFileSlug(reportName)
  const fileName = `StrukPintar_${slug}${getTodayIsoDate()}.xlsx`
  XLSX.writeFile(workbook, fileName)
}

const ID_MONTH_MAP: Record<string, string> = {
  jan: '01',
  januari: '01',
  feb: '02',
  februari: '02',
  mar: '03',
  maret: '03',
  apr: '04',
  april: '04',
  mei: '05',
  may: '05',
  jun: '06',
  juni: '06',
  jul: '07',
  juli: '07',
  agu: '08',
  ags: '08',
  agustus: '08',
  aug: '08',
  sep: '09',
  sept: '09',
  september: '09',
  okt: '10',
  oct: '10',
  oktober: '10',
  nov: '11',
  november: '11',
  des: '12',
  dec: '12',
  desember: '12',
}

function parseSpreadsheetDate(XLSX: typeof XLSXType, raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 25000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw)
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`
    }
  }

  const text = String(raw ?? '').trim()
  if (!text) return getTodayIsoDate()

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text

  const dmySlash = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/)
  if (dmySlash) {
    const d = dmySlash[1].padStart(2, '0')
    const m = dmySlash[2].padStart(2, '0')
    const y = dmySlash[3].length === 2 ? `20${dmySlash[3]}` : dmySlash[3]
    return `${y}-${m}-${d}`
  }

  // Format Indonesia: "26 Nov 2026" atau "26 November 2026"
  const idMatch = text.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/)
  if (idMatch) {
    const d = idMatch[1].padStart(2, '0')
    const m = ID_MONTH_MAP[idMatch[2].toLowerCase()]
    const y = idMatch[3]
    if (m) return `${y}-${m}-${d}`
  }

  return getTodayIsoDate()
}

function parseSpreadsheetNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw))
  }
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[.,]00$/, '')
    .replace(/[^\d]/g, '')
  return parseInt(cleaned, 10) || 0
}

function normalizeImportedCategory(raw: unknown): ExpenseCategory {
  const text = String(raw ?? '').trim()
  for (const cat of EXPENSE_CATEGORIES) {
    if (cat.toLowerCase() === text.toLowerCase()) return cat
  }
  const lower = text.toLowerCase()
  if (lower.includes('makan') || lower.includes('minum')) return 'Makanan & Minuman'
  if (lower.includes('bbm') || lower.includes('trans')) return 'Transportasi/BBM'
  if (lower.includes('tagih')) return 'Tagihan'
  if (lower.includes('sehat') || lower.includes('obat')) return 'Kesehatan'
  if (lower.includes('belanja')) return 'Belanja Bulanan'
  return 'Lainnya'
}

function parseItemsSummaryColumn(summaryText: string, fallbackTotal: number): ReceiptItem[] {
  const trimmed = summaryText.trim()
  if (!trimmed) {
    return [{ id: createItemId(), name: 'Pembelian Barang', qty: 1, price: fallbackTotal }]
  }

  const parts = trimmed
    .split(/[\r\n;]+/)
    .map((p) => p.replace(/^\s*(?:[•*-]|\d+[.)])\s+/, '').trim())
    .filter(Boolean)

  const parsed: ReceiptItem[] = []
  for (const part of parts) {
    // Format: "Nama Barang (2 x Rp 19.500)" atau "Nama Barang (2 x 19500)"
    const m = part.match(/^(.+?)\s*\(\s*(\d+)\s*[xX×]\s*(?:Rp\.?\s*)?([\d.,]+)\s*\)$/)
    if (m) {
      const name = m[1].trim()
      const qty = Math.max(1, parseInt(m[2], 10) || 1)
      const price = parseSpreadsheetNumber(m[3])
      if (name) {
        parsed.push({ id: createItemId(), name, qty, price })
        continue
      }
    }
    parsed.push({
      id: createItemId(),
      name: part,
      qty: 1,
      price: parts.length === 1 ? fallbackTotal : 0,
    })
  }

  return parsed.length > 0
    ? parsed
    : [{ id: createItemId(), name: 'Pembelian Barang', qty: 1, price: fallbackTotal }]
}

function buildSuggestedReportNameFromFilename(fileName: string): string {
  const withoutExt = fileName.replace(/\.(xlsx|xls)$/i, '')
  const stripped = withoutExt
    .replace(/^StrukPintar[_-]?/i, '')
    .replace(/^Laporan[_-]?Pengeluaran[_-]?/i, '')
    .replace(/^Laporan[_-]?/i, '')
    .replace(/[_-]?\d{4}-\d{2}-\d{2}$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()

  return stripped || `Impor ${formatIndonesianDate(getTodayIsoDate())}`
}

/**
 * Mencari baris judul kolom secara otomatis (mendukung format baru dengan baris judul laporan di atas maupun format lama yang mulai di baris 1)
 */
function extractSheetRecordsWithDetectedHeader(
  XLSX: typeof XLSXType,
  sheet: XLSXType.WorkSheet,
): Array<Record<string, unknown>> {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
  })

  let headerRowIndex = -1
  for (let r = 0; r < Math.min(matrix.length, 15); r++) {
    const cells = matrix[r].map((c) => String(c ?? '').trim().toLowerCase())
    if (
      cells.includes('nama toko') ||
      cells.includes('toko') ||
      cells.includes('merchant')
    ) {
      headerRowIndex = r
      break
    }
  }

  if (headerRowIndex === -1) return []

  const headers = matrix[headerRowIndex].map((c) => String(c ?? '').trim())
  const records: Array<Record<string, unknown>> = []

  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const row = matrix[r]
    if (!Array.isArray(row)) continue
    const obj: Record<string, unknown> = {}
    let hasValue = false
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c]
      if (!key) continue
      const val = row[c] ?? ''
      if (String(val).trim() !== '') hasValue = true
      obj[key] = val
    }
    if (hasValue) records.push(obj)
  }

  return records
}

function isSummaryOrFooterText(text: string): boolean {
  return /^(total\b|selisih\b|subtotal\b)/i.test(text.trim())
}

/**
 * Membaca workbook Excel (format baru dengan Kode Transaksi maupun format lama StrukPintar)
 */
export function parseTransactionsFromWorkbook(
  XLSX: typeof XLSXType,
  workbook: XLSXType.WorkBook,
  fileName: string,
): { suggestedName: string; transactions: Transaction[] } {
  const sheetNames = workbook.SheetNames
  if (sheetNames.length === 0) {
    throw new Error('File tidak memiliki lembar data.')
  }

  const nowIso = new Date().toISOString()
  const detailSheetName = sheetNames.find((n) =>
    n.toLowerCase().includes('rincian'),
  )
  const summarySheetName =
    sheetNames.find((n) => n.toLowerCase().includes('laporan')) || sheetNames[0]

  // Kumpulkan total transaksi dari sheet "Laporan Pengeluaran" jika tersedia
  const summaryByCode = new Map<string, number>()
  const summaryRows =
    summarySheetName && workbook.Sheets[summarySheetName]
      ? extractSheetRecordsWithDetectedHeader(XLSX, workbook.Sheets[summarySheetName])
      : []

  for (const r of summaryRows) {
    const m = String(r['Nama Toko'] ?? r['Toko'] ?? r['Merchant'] ?? '').trim()
    if (!m || isSummaryOrFooterText(m)) continue
    const code = String(r['Kode Transaksi'] ?? '').trim()
    const tot = parseSpreadsheetNumber(
      r['Total Harga (Rp)'] ?? r['Total (Rp)'] ?? r['Total'] ?? 0,
    )
    if (code && tot > 0) {
      summaryByCode.set(code, tot)
    }
  }

  // Jika ada sheet "Rincian Per Barang", baca per item
  if (detailSheetName && workbook.Sheets[detailSheetName]) {
    const detailRows = extractSheetRecordsWithDetectedHeader(
      XLSX,
      workbook.Sheets[detailSheetName],
    )

    const hasTransactionCode = detailRows.some(
      (row) => String(row['Kode Transaksi'] ?? '').trim().length > 0,
    )

    if (hasTransactionCode) {
      const groupedByCode = new Map<
        string,
        {
          code: string
          date: string
          merchant: string
          category: ExpenseCategory
          items: ReceiptItem[]
        }
      >()

      for (const row of detailRows) {
        const merchant = String(row['Nama Toko'] ?? '').trim()
        const itemName = String(row['Nama Barang'] ?? '').trim()
        const code = String(row['Kode Transaksi'] ?? '').trim()
        if (
          !code ||
          !merchant ||
          !itemName ||
          isSummaryOrFooterText(merchant) ||
          isSummaryOrFooterText(itemName)
        ) {
          continue
        }
        const date = parseSpreadsheetDate(XLSX, row['Tanggal'])
        const category = normalizeImportedCategory(row['Kategori'])
        const qty = Math.max(
          1,
          parseSpreadsheetNumber(row['Jumlah (Qty)'] ?? row['Qty'] ?? 1),
        )
        const price = parseSpreadsheetNumber(
          row['Harga Satuan (Rp)'] ?? row['Harga Satuan'] ?? row['Harga'] ?? 0,
        )
        const item: ReceiptItem = { id: createItemId(), name: itemName, qty, price }
        const existing = groupedByCode.get(code)
        if (existing) {
          existing.items.push(item)
        } else {
          groupedByCode.set(code, { code, date, merchant, category, items: [item] })
        }
      }

      if (groupedByCode.size > 0) {
        const transactions: Transaction[] = Array.from(groupedByCode.values()).map(
          (entry) => {
            const itemsSum = entry.items.reduce((s, it) => s + it.qty * it.price, 0)
            const total = summaryByCode.get(entry.code) ?? itemsSum
            return {
              id: createTransactionId(),
              merchant: entry.merchant,
              date: entry.date,
              category: entry.category,
              items: entry.items,
              total,
              sourceMode: 'manual',
              createdAt: nowIso,
            }
          },
        )

        return {
          suggestedName: buildSuggestedReportNameFromFilename(fileName),
          transactions,
        }
      }
    } else if (summaryRows.length === 0) {
      // Format Excel lama tanpa Kode Transaksi dan tanpa sheet ringkasan: kelompokkan berurutan agar transaksi tidak bertabrakan jauh
      const sequentialGroups: Array<{
        key: string
        date: string
        merchant: string
        category: ExpenseCategory
        items: ReceiptItem[]
      }> = []

      for (const row of detailRows) {
        const merchant = String(row['Nama Toko'] ?? '').trim()
        const itemName = String(row['Nama Barang'] ?? '').trim()
        if (
          !merchant ||
          !itemName ||
          isSummaryOrFooterText(merchant) ||
          isSummaryOrFooterText(itemName)
        ) {
          continue
        }
        const date = parseSpreadsheetDate(XLSX, row['Tanggal'])
        const category = normalizeImportedCategory(row['Kategori'])
        const qty = Math.max(
          1,
          parseSpreadsheetNumber(row['Jumlah (Qty)'] ?? row['Qty'] ?? 1),
        )
        const price = parseSpreadsheetNumber(
          row['Harga Satuan (Rp)'] ?? row['Harga Satuan'] ?? row['Harga'] ?? 0,
        )
        const key = `${date}__${merchant.toLowerCase()}__${category}`
        const item: ReceiptItem = { id: createItemId(), name: itemName, qty, price }
        const prev = sequentialGroups[sequentialGroups.length - 1]
        if (prev && prev.key === key) {
          prev.items.push(item)
        } else {
          sequentialGroups.push({ key, date, merchant, category, items: [item] })
        }
      }

      if (sequentialGroups.length > 0) {
        const transactions: Transaction[] = sequentialGroups.map((entry) => ({
          id: createTransactionId(),
          merchant: entry.merchant,
          date: entry.date,
          category: entry.category,
          items: entry.items,
          total: entry.items.reduce((s, it) => s + it.qty * it.price, 0),
          sourceMode: 'manual',
          createdAt: nowIso,
        }))

        return {
          suggestedName: buildSuggestedReportNameFromFilename(fileName),
          transactions,
        }
      }
    }
  }

  // Baca dari sheet "Laporan Pengeluaran" (aman juga untuk file lama tanpa Kode Transaksi karena setiap baris adalah 1 transaksi terpisah)
  const transactions: Transaction[] = []
  for (const row of summaryRows) {
    const merchant = String(
      row['Nama Toko'] ?? row['Toko'] ?? row['Merchant'] ?? '',
    ).trim()
    const itemsRaw = String(
      row['Daftar Barang'] ?? row['Rincian Barang'] ?? row['Barang'] ?? '',
    ).trim()

    if (
      !merchant ||
      isSummaryOrFooterText(merchant) ||
      isSummaryOrFooterText(itemsRaw)
    ) {
      continue
    }

    const date = parseSpreadsheetDate(XLSX, row['Tanggal'] ?? row['Date'])
    const category = normalizeImportedCategory(row['Kategori'] ?? row['Category'])
    const total = parseSpreadsheetNumber(
      row['Total Harga (Rp)'] ?? row['Total (Rp)'] ?? row['Total'] ?? 0,
    )
    const items = parseItemsSummaryColumn(itemsRaw, total)
    const finalTotal =
      total > 0 ? total : items.reduce((s, it) => s + it.qty * it.price, 0)

    if (finalTotal <= 0 && items.length === 0) continue

    transactions.push({
      id: createTransactionId(),
      merchant,
      date,
      category,
      items,
      total: finalTotal,
      sourceMode: 'manual',
      createdAt: nowIso,
    })
  }

  if (transactions.length === 0) {
    throw new Error(
      'Tidak ditemukan data transaksi yang valid di file ini. Pastikan file berasal dari ekspor StrukPintar (.xlsx).',
    )
  }

  return {
    suggestedName: buildSuggestedReportNameFromFilename(fileName),
    transactions,
  }
}

/**
 * Membaca file Excel (.xlsx/.xls) agar bisa dilanjutkan atau dibuka sebagai laporan baru
 */
export async function importTransactionsFromSpreadsheetFile(
  file: File,
): Promise<{ suggestedName: string; transactions: Transaction[] }> {
  if (!/\.(xlsx|xls)$/i.test(file.name)) {
    throw new Error('Gunakan file Excel (.xlsx atau .xls).')
  }

  const XLSX = await import('xlsx')
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  return parseTransactionsFromWorkbook(XLSX, workbook, file.name)
}

/**
 * Menggabungkan transaksi hasil impor ke laporan yang sudah ada tanpa menggandakan transaksi yang sama persis
 */
export function mergeImportedTransactions(
  existing: Transaction[],
  incoming: Transaction[],
): { merged: Transaction[]; addedCount: number; skippedCount: number } {
  const makeSignature = (t: Transaction) => {
    const itemsSig = t.items
      .map((it) => `${it.name.trim().toLowerCase()}:${it.qty}:${it.price}`)
      .join('|')
    return `${t.date}|${t.merchant.trim().toLowerCase()}|${t.category}|${t.total}|${itemsSig}`
  }

  const existingSignatures = new Set(existing.map(makeSignature))
  const toAdd: Transaction[] = []
  let skippedCount = 0

  for (const trx of incoming) {
    const sig = makeSignature(trx)
    if (existingSignatures.has(sig)) {
      skippedCount++
    } else {
      existingSignatures.add(sig)
      toAdd.push(trx)
    }
  }

  return {
    merged: [...toAdd, ...existing],
    addedCount: toAdd.length,
    skippedCount,
  }
}
