import type ExcelJSType from 'exceljs'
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

interface ParsedExcelImage {
  base64: string
  extension: 'jpeg' | 'png' | 'gif'
  width: number
  height: number
}

function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i)
  }
  return out
}

function readImageDimensionsFromBytes(
  bytes: Uint8Array,
  extension: 'jpeg' | 'png' | 'gif',
): { width: number; height: number } {
  // PNG: signature 8 byte + IHDR chunk (width di 16..19, height di 20..23)
  if (extension === 'png' && bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const width = view.getUint32(16, false)
    const height = view.getUint32(20, false)
    if (width > 0 && height > 0) return { width, height }
  }

  // GIF: width di 6..7, height di 8..9 (little-endian)
  if (extension === 'gif' && bytes.length >= 10 && bytes[0] === 0x47 && bytes[1] === 0x49) {
    const width = bytes[6] | (bytes[7] << 8)
    const height = bytes[8] | (bytes[9] << 8)
    if (width > 0 && height > 0) return { width, height }
  }

  // JPEG: cari marker SOF0..SOF3 (0xC0..0xC3) untuk membaca dimensi asli
  if (extension === 'jpeg' && bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1
        continue
      }
      const marker = bytes[offset + 1]
      if (marker === 0xd9 || marker === 0xda) break
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) {
        offset += 2
        continue
      }
      const segmentLength = (bytes[offset + 2] << 8) | bytes[offset + 3]
      if (segmentLength < 2) break
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        const height = (bytes[offset + 5] << 8) | bytes[offset + 6]
        const width = (bytes[offset + 7] << 8) | bytes[offset + 8]
        if (width > 0 && height > 0) return { width, height }
      }
      offset += 2 + segmentLength
    }
  }

  return { width: 600, height: 800 }
}

async function convertDataUrlToJpegInBrowser(dataUrl: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth || img.width || 600
        canvas.height = img.naturalHeight || img.height || 800
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0)
        resolve(canvas.toDataURL('image/jpeg', 0.88))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = dataUrl
  })
}

async function parseReceiptDataUrlForExcel(dataUrl: string): Promise<ParsedExcelImage | null> {
  const trimmed = dataUrl.trim()
  const match = trimmed.match(/^data:image\/([a-zA-Z0-9.+-]+);base64,(.+)$/)
  if (!match) return null

  const rawSubtype = match[1].toLowerCase()
  let base64 = match[2].replace(/\s+/g, '')
  let extension: 'jpeg' | 'png' | 'gif'

  if (rawSubtype === 'jpeg' || rawSubtype === 'jpg') {
    extension = 'jpeg'
  } else if (rawSubtype === 'png') {
    extension = 'png'
  } else if (rawSubtype === 'gif') {
    extension = 'gif'
  } else {
    const converted = await convertDataUrlToJpegInBrowser(trimmed)
    if (!converted) return null
    const convMatch = converted.match(/^data:image\/jpeg;base64,(.+)$/i)
    if (!convMatch) return null
    base64 = convMatch[1]
    extension = 'jpeg'
  }

  if (!base64) return null
  try {
    const bytes = base64ToBytes(base64)
    const { width, height } = readImageDimensionsFromBytes(bytes, extension)
    return { base64, extension, width, height }
  } catch {
    return null
  }
}

function getTransactionPhotos(trx: Transaction): string[] {
  if (Array.isArray(trx.receiptImages) && trx.receiptImages.length > 0) {
    return trx.receiptImages.filter((u) => typeof u === 'string' && u.startsWith('data:image/'))
  }
  if (trx.receiptImageDataUrl && trx.receiptImageDataUrl.startsWith('data:image/')) {
    return [trx.receiptImageDataUrl]
  }
  return []
}

const EXCEL_COLORS = {
  bannerBg: 'FF0F4C5C',
  bannerText: 'FFFFFFFF',
  subtitleBg: 'FFE6F1F4',
  subtitleText: 'FF0F4C5C',
  headerBg: 'FF155E75',
  headerText: 'FFFFFFFF',
  zebraBg: 'FFFAF8F3',
  whiteBg: 'FFFFFFFF',
  totalBg: 'FFECFDF5',
  totalText: 'FF065F46',
  totalBorder: 'FF047857',
  adjustBg: 'FFFFFBEB',
  adjustText: 'FF92400E',
  border: 'FFD6D0C4',
  headerBorder: 'FF0F4C5C',
  textPrimary: 'FF1C1917',
  textMuted: 'FF57534E',
  codeText: 'FF0F4C5C',
  photoOkText: 'FF047857',
  photoEmptyText: 'FFA8A29E',
} as const

const RUPIAH_NUM_FMT = '"Rp "#,##0'
const INT_NUM_FMT = '#,##0'
const PCT_NUM_FMT = '0.0%'
const EMU_PER_PX = 9525
const EXCEL_FONT_FAMILY = 'Times New Roman'

function applyThinBorder(cell: ExcelJSType.Cell, color: string = EXCEL_COLORS.border): void {
  cell.border = {
    top: { style: 'thin', color: { argb: color } },
    left: { style: 'thin', color: { argb: color } },
    bottom: { style: 'thin', color: { argb: color } },
    right: { style: 'thin', color: { argb: color } },
  }
}

function applyTotalBorder(cell: ExcelJSType.Cell): void {
  cell.border = {
    top: { style: 'thin', color: { argb: EXCEL_COLORS.totalBorder } },
    left: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
    bottom: { style: 'double', color: { argb: EXCEL_COLORS.totalBorder } },
    right: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
  }
}

function setupSheetBannerAndHeader(
  sheet: ExcelJSType.Worksheet,
  columnCount: number,
  title: string,
  subtitle: string,
  headers: string[],
): void {
  sheet.views = [{ showGridLines: true }]
  sheet.pageSetup = {
    orientation: 'landscape',
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.4,
      right: 0.4,
      top: 0.5,
      bottom: 0.5,
      header: 0.25,
      footer: 0.25,
    },
  }

  // Baris 1: Judul Utama
  const titleRow = sheet.getRow(1)
  titleRow.height = 34
  sheet.mergeCells(1, 1, 1, columnCount)
  const titleCell = sheet.getCell(1, 1)
  titleCell.value = title
  titleCell.font = {
    name: EXCEL_FONT_FAMILY,
    size: 14,
    bold: true,
    color: { argb: EXCEL_COLORS.bannerText },
  }
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: EXCEL_COLORS.bannerBg },
  }
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

  // Baris 2: Subjudul / Info Ringkas
  const subRow = sheet.getRow(2)
  subRow.height = 22
  sheet.mergeCells(2, 1, 2, columnCount)
  const subCell = sheet.getCell(2, 1)
  subCell.value = subtitle
  subCell.font = {
    name: EXCEL_FONT_FAMILY,
    size: 10,
    italic: true,
    color: { argb: EXCEL_COLORS.subtitleText },
  }
  subCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: EXCEL_COLORS.subtitleBg },
  }
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }

  // Baris 3: Spasi bersih
  sheet.getRow(3).height = 8

  // Baris 4: Header Kolom
  const headerRow = sheet.getRow(4)
  headerRow.height = 28
  headers.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1)
    cell.value = label
    cell.font = {
      name: EXCEL_FONT_FAMILY,
      size: 10.5,
      bold: true,
      color: { argb: EXCEL_COLORS.headerText },
    }
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: EXCEL_COLORS.headerBg },
    }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    applyThinBorder(cell, EXCEL_COLORS.headerBorder)
  })
}

function fitPhotoInBox(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  const safeW = Math.max(1, naturalWidth)
  const safeH = Math.max(1, naturalHeight)
  const ratio = Math.min(maxWidth / safeW, maxHeight / safeH, 1)
  return {
    width: Math.max(48, Math.round(safeW * ratio)),
    height: Math.max(48, Math.round(safeH * ratio)),
  }
}

/**
 * Menyusun workbook Excel (.xlsx) rapi dengan styling penuh, rumus otomatis,
 * dan lembar khusus "Lampiran Foto Struk" yang menyematkan gambar nota asli.
 */
export async function buildStyledExcelWorkbook(
  ExcelJS: typeof ExcelJSType,
  transactions: Transaction[],
  reportName?: string,
): Promise<{ workbook: ExcelJSType.Workbook; photoCount: number }> {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'StrukPintar'
  workbook.created = new Date()
  workbook.modified = new Date()

  const cleanReportName = (reportName || 'Laporan Pengeluaran').trim()
  const downloadDateLabel = formatIndonesianDate(getTodayIsoDate())
  const idNumberFormatter = new Intl.NumberFormat('id-ID')
  const grandTotal = transactions.reduce((sum, t) => sum + t.total, 0)
  const totalItemEntries = transactions.reduce((sum, t) => sum + t.items.length, 0)

  const photoAttachments: Array<{
    trxCode: string
    trx: Transaction
    photoIndex: number
    photoTotal: number
    dataUrl: string
  }> = []

  // Pre-parse & daftarkan setiap gambar sekali saja agar ukuran file Excel tetap ringan
  const registeredImages = new Map<
    string,
    { imageId: number; width: number; height: number }
  >()

  async function registerExcelImage(
    dataUrl: string,
  ): Promise<{ imageId: number; width: number; height: number } | null> {
    const cached = registeredImages.get(dataUrl)
    if (cached) return cached
    const parsed = await parseReceiptDataUrlForExcel(dataUrl)
    if (!parsed) return null
    const imageId = workbook.addImage({
      base64: parsed.base64,
      extension: parsed.extension,
    })
    const entry = { imageId, width: parsed.width, height: parsed.height }
    registeredImages.set(dataUrl, entry)
    return entry
  }

  transactions.forEach((trx, idx) => {
    const trxCode = formatExcelTransactionCode(idx)
    const photos = getTransactionPhotos(trx)
    photos.forEach((dataUrl, pIdx) => {
      photoAttachments.push({
        trxCode,
        trx,
        photoIndex: pIdx + 1,
        photoTotal: photos.length,
        dataUrl,
      })
    })
  })

  // ==================== SHEET 1: Laporan Pengeluaran ====================
  const wsLaporan = workbook.addWorksheet('Laporan Pengeluaran', {
    properties: { defaultRowHeight: 24 },
  })
  wsLaporan.columns = [
    { width: 7 },  // A: No
    { width: 18 }, // B: Kode Transaksi
    { width: 16 }, // C: Tanggal
    { width: 28 }, // D: Nama Toko
    { width: 22 }, // E: Kategori
    { width: 15 }, // F: Jumlah Item
    { width: 48 }, // G: Daftar Barang
    { width: 22 }, // H: Total Harga (Rp)
    { width: 36 }, // I: Foto Struk (~260px)
  ]

  setupSheetBannerAndHeader(
    wsLaporan,
    9,
    `LAPORAN PENGELUARAN — ${cleanReportName}`,
    `Diunduh: ${downloadDateLabel}   •   Jumlah Transaksi: ${transactions.length} struk   •   Foto Struk: ${photoAttachments.length} foto`,
    [
      'No',
      'Kode Transaksi',
      'Tanggal',
      'Nama Toko',
      'Kategori',
      'Jumlah Item',
      'Daftar Barang',
      'Total Harga (Rp)',
      'Foto Struk',
    ],
  )

  const firstDataRow1 = 5
  const sheet1PhotoColWidthPx = 258
  for (let idx = 0; idx < transactions.length; idx++) {
    const trx = transactions[idx]
    const r = firstDataRow1 + idx
    const trxCode = formatExcelTransactionCode(idx)
    const photos = getTransactionPhotos(trx)
    const itemsSummary = trx.items
      .map((it) => `• ${it.name} (${it.qty} x Rp ${idNumberFormatter.format(it.price)})`)
      .join('\n')

    const row = wsLaporan.getRow(r)
    row.values = [
      idx + 1,
      trxCode,
      formatIndonesianDate(trx.date),
      trx.merchant,
      trx.category,
      trx.items.length,
      itemsSummary,
      trx.total,
      photos.length === 0 ? '-' : '',
    ]

    // Sematkan foto struk langsung di kolom I (Foto Struk) secara proporsional & rapi
    const drawnImages: Array<{ imageId: number; width: number; height: number; leftPx: number }> =
      []
    if (photos.length === 1) {
      const reg = await registerExcelImage(photos[0])
      if (reg) {
        const fitted = fitPhotoInBox(reg.width, reg.height, 214, 146)
        const leftPx = Math.max(10, Math.round((sheet1PhotoColWidthPx - fitted.width) / 2))
        drawnImages.push({ imageId: reg.imageId, width: fitted.width, height: fitted.height, leftPx })
      } else {
        row.getCell(9).value = '-'
      }
    } else if (photos.length >= 2) {
      const visiblePhotos = photos.slice(0, 2)
      const regs: Array<{ imageId: number; width: number; height: number }> = []
      for (const photo of visiblePhotos) {
        const reg = await registerExcelImage(photo)
        if (reg) {
          const fitted = fitPhotoInBox(reg.width, reg.height, 112, 142)
          regs.push({ imageId: reg.imageId, width: fitted.width, height: fitted.height })
        }
      }
      if (regs.length === 2) {
        const gapPx = 10
        const groupWidth = regs[0].width + gapPx + regs[1].width
        const startX = Math.max(8, Math.round((sheet1PhotoColWidthPx - groupWidth) / 2))
        drawnImages.push({ ...regs[0], leftPx: startX })
        drawnImages.push({ ...regs[1], leftPx: startX + regs[0].width + gapPx })
      } else if (regs.length === 1) {
        const leftPx = Math.max(10, Math.round((sheet1PhotoColWidthPx - regs[0].width) / 2))
        drawnImages.push({ ...regs[0], leftPx })
      } else {
        row.getCell(9).value = '-'
      }
    }

    const maxDrawnPhotoHeightPx = drawnImages.reduce((m, img) => Math.max(m, img.height), 0)
    const lineCount = Math.max(1, trx.items.length)
    const textHeightPt = Math.max(28, Math.min(240, lineCount * 18 + 14))
    const photoHeightPt =
      maxDrawnPhotoHeightPx > 0 ? Math.round((maxDrawnPhotoHeightPx + 24) * 0.75) : 0
    row.height = Math.max(textHeightPt, photoHeightPt)

    const rowHeightPx = Math.round(row.height / 0.75)
    for (const img of drawnImages) {
      const topPx = Math.max(10, Math.round((rowHeightPx - img.height) / 2))
      wsLaporan.addImage(img.imageId, {
        tl: {
          nativeCol: 8,
          nativeColOff: Math.round(img.leftPx * EMU_PER_PX),
          nativeRow: r - 1,
          nativeRowOff: Math.round(topPx * EMU_PER_PX),
        } as unknown as ExcelJSType.Anchor,
        ext: { width: img.width, height: img.height },
        editAs: 'oneCell',
      })
    }
    const rowBg = idx % 2 === 1 ? EXCEL_COLORS.zebraBg : EXCEL_COLORS.whiteBg

    for (let col = 1; col <= 9; col++) {
      const cell = row.getCell(col)
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } }
      cell.font = {
        name: EXCEL_FONT_FAMILY,
        size: 10,
        color: { argb: EXCEL_COLORS.textPrimary },
      }
      applyThinBorder(cell)
    }

    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(2).font = {
      name: EXCEL_FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: EXCEL_COLORS.codeText },
    }
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(4).alignment = {
      vertical: 'middle',
      horizontal: 'left',
      wrapText: true,
      indent: 1,
    }
    row.getCell(4).font = {
      name: EXCEL_FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: EXCEL_COLORS.textPrimary },
    }
    row.getCell(5).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    row.getCell(6).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(6).numFmt = INT_NUM_FMT
    row.getCell(7).alignment = {
      vertical: 'middle',
      horizontal: 'left',
      wrapText: true,
      indent: 1,
    }
    row.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(8).numFmt = RUPIAH_NUM_FMT
    row.getCell(8).font = {
      name: EXCEL_FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: EXCEL_COLORS.textPrimary },
    }
    row.getCell(9).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(9).font = {
      name: EXCEL_FONT_FAMILY,
      size: 10,
      color: { argb: EXCEL_COLORS.photoEmptyText },
    }
  }

  const lastDataRow1 = firstDataRow1 + transactions.length - 1
  const totalRowIndex1 = firstDataRow1 + transactions.length
  const totalRow1 = wsLaporan.getRow(totalRowIndex1)
  totalRow1.height = 30
  wsLaporan.mergeCells(totalRowIndex1, 1, totalRowIndex1, 5)
  totalRow1.getCell(1).value = 'TOTAL PENGELUARAN'
  totalRow1.getCell(6).value =
    transactions.length > 0
      ? { formula: `SUM(F${firstDataRow1}:F${lastDataRow1})`, result: totalItemEntries }
      : 0
  totalRow1.getCell(7).value = `${transactions.length} transaksi tercatat`
  totalRow1.getCell(8).value =
    transactions.length > 0
      ? { formula: `SUM(H${firstDataRow1}:H${lastDataRow1})`, result: grandTotal }
      : 0
  // Baris total sengaja dikosongkan pada kolom Foto Struk (tanpa gambar / teks)
  totalRow1.getCell(9).value = ''

  for (let col = 1; col <= 9; col++) {
    const cell = totalRow1.getCell(col)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.totalBg } }
    cell.font = {
      name: EXCEL_FONT_FAMILY,
      size: 10.5,
      bold: true,
      color: { argb: EXCEL_COLORS.totalText },
    }
    applyTotalBorder(cell)
  }
  totalRow1.getCell(1).alignment = { vertical: 'middle', horizontal: 'right', indent: 1 }
  totalRow1.getCell(6).alignment = { vertical: 'middle', horizontal: 'center' }
  totalRow1.getCell(6).numFmt = INT_NUM_FMT
  totalRow1.getCell(7).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  totalRow1.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' }
  totalRow1.getCell(8).numFmt = RUPIAH_NUM_FMT
  totalRow1.getCell(9).alignment = { vertical: 'middle', horizontal: 'center' }

  // ==================== SHEET 2: Rincian Per Barang ====================
  const wsRincian = workbook.addWorksheet('Rincian Per Barang', {
    properties: { defaultRowHeight: 24 },
  })
  wsRincian.columns = [
    { width: 7 },  // A: No
    { width: 18 }, // B: Kode Transaksi
    { width: 16 }, // C: Tanggal
    { width: 28 }, // D: Nama Toko
    { width: 22 }, // E: Kategori
    { width: 40 }, // F: Nama Barang
    { width: 15 }, // G: Jumlah (Qty)
    { width: 20 }, // H: Harga Satuan (Rp)
    { width: 21 }, // I: Subtotal (Rp)
  ]

  setupSheetBannerAndHeader(
    wsRincian,
    9,
    `RINCIAN PER BARANG — ${cleanReportName}`,
    'Setiap baris barang terhubung dengan Kode Transaksi pada lembar Laporan Pengeluaran',
    [
      'No',
      'Kode Transaksi',
      'Tanggal',
      'Nama Toko',
      'Kategori',
      'Nama Barang',
      'Jumlah (Qty)',
      'Harga Satuan (Rp)',
      'Subtotal (Rp)',
    ],
  )

  const detailEntries: Array<{
    no: number
    trxCode: string
    date: string
    merchant: string
    category: ExpenseCategory
    name: string
    qty: number
    price: number
  }> = []

  let itemCounter = 1
  transactions.forEach((trx, idx) => {
    const trxCode = formatExcelTransactionCode(idx)
    for (const item of trx.items) {
      detailEntries.push({
        no: itemCounter++,
        trxCode,
        date: formatIndonesianDate(trx.date),
        merchant: trx.merchant,
        category: trx.category,
        name: item.name,
        qty: item.qty,
        price: item.price,
      })
    }
  })

  const firstDataRow2 = 5
  detailEntries.forEach((entry, idx) => {
    const r = firstDataRow2 + idx
    const row = wsRincian.getRow(r)
    row.height = 24
    row.values = [
      entry.no,
      entry.trxCode,
      entry.date,
      entry.merchant,
      entry.category,
      entry.name,
      entry.qty,
      entry.price,
      { formula: `G${r}*H${r}`, result: entry.qty * entry.price },
    ]
    const rowBg = idx % 2 === 1 ? EXCEL_COLORS.zebraBg : EXCEL_COLORS.whiteBg
    for (let col = 1; col <= 9; col++) {
      const cell = row.getCell(col)
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } }
      cell.font = { name: EXCEL_FONT_FAMILY, size: 10, color: { argb: EXCEL_COLORS.textPrimary } }
      applyThinBorder(cell)
    }
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(2).font = {
      name: EXCEL_FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: EXCEL_COLORS.codeText },
    }
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(4).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 }
    row.getCell(5).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    row.getCell(6).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 }
    row.getCell(7).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(7).numFmt = INT_NUM_FMT
    row.getCell(8).alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(8).numFmt = RUPIAH_NUM_FMT
    row.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(9).numFmt = RUPIAH_NUM_FMT
    row.getCell(9).font = {
      name: EXCEL_FONT_FAMILY,
      size: 10,
      bold: true,
      color: { argb: EXCEL_COLORS.textPrimary },
    }
  })

  const totalQtyAll = detailEntries.reduce((sum, e) => sum + e.qty, 0)
  const itemsGrandTotal = detailEntries.reduce((sum, e) => sum + e.qty * e.price, 0)
  const lastDataRow2 = firstDataRow2 + detailEntries.length - 1
  const totalRowIndex2 = firstDataRow2 + detailEntries.length
  const totalRow2 = wsRincian.getRow(totalRowIndex2)
  totalRow2.height = 28
  totalRow2.values = [
    '',
    '',
    '',
    '',
    '',
    'TOTAL RINCIAN BARANG',
    detailEntries.length > 0
      ? { formula: `SUM(G${firstDataRow2}:G${lastDataRow2})`, result: totalQtyAll }
      : 0,
    '',
    detailEntries.length > 0
      ? { formula: `SUM(I${firstDataRow2}:I${lastDataRow2})`, result: itemsGrandTotal }
      : 0,
  ]
  for (let col = 1; col <= 9; col++) {
    const cell = totalRow2.getCell(col)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.totalBg } }
    cell.font = {
      name: EXCEL_FONT_FAMILY,
      size: 10.5,
      bold: true,
      color: { argb: EXCEL_COLORS.totalText },
    }
    applyTotalBorder(cell)
  }
  totalRow2.getCell(6).alignment = { vertical: 'middle', horizontal: 'right', indent: 1 }
  totalRow2.getCell(7).alignment = { vertical: 'middle', horizontal: 'center' }
  totalRow2.getCell(7).numFmt = INT_NUM_FMT
  totalRow2.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' }
  totalRow2.getCell(9).numFmt = RUPIAH_NUM_FMT

  const totalAdjustment = grandTotal - itemsGrandTotal
  if (detailEntries.length > 0 && totalAdjustment !== 0) {
    const adjRowIdx = totalRowIndex2 + 1
    const adjRow = wsRincian.getRow(adjRowIdx)
    adjRow.height = 24
    adjRow.values = [
      '',
      '',
      '',
      '',
      '',
      'Selisih Diskon / Pajak / Penyesuaian Struk',
      '',
      '',
      totalAdjustment,
    ]
    for (let col = 1; col <= 9; col++) {
      const cell = adjRow.getCell(col)
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.adjustBg } }
      cell.font = { name: EXCEL_FONT_FAMILY, size: 10, italic: true, color: { argb: EXCEL_COLORS.adjustText } }
      applyThinBorder(cell)
    }
    adjRow.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' }
    adjRow.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' }
    adjRow.getCell(9).numFmt = RUPIAH_NUM_FMT

    const finalRowIdx = totalRowIndex2 + 2
    const finalRow = wsRincian.getRow(finalRowIdx)
    finalRow.height = 30
    finalRow.values = [
      '',
      '',
      '',
      '',
      '',
      'TOTAL AKHIR SESUAI STRUK',
      '',
      '',
      { formula: `I${totalRowIndex2}+I${adjRowIdx}`, result: grandTotal },
    ]
    for (let col = 1; col <= 9; col++) {
      const cell = finalRow.getCell(col)
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.totalBg } }
      cell.font = { name: EXCEL_FONT_FAMILY, size: 10.5, bold: true, color: { argb: EXCEL_COLORS.totalText } }
      applyTotalBorder(cell)
    }
    finalRow.getCell(6).alignment = { vertical: 'middle', horizontal: 'right', indent: 1 }
    finalRow.getCell(9).alignment = { vertical: 'middle', horizontal: 'right' }
    finalRow.getCell(9).numFmt = RUPIAH_NUM_FMT
  }

  // ==================== SHEET 3: Ringkasan Kategori ====================
  const wsKategori = workbook.addWorksheet('Ringkasan Kategori', {
    properties: { defaultRowHeight: 22 },
  })
  wsKategori.columns = [
    { width: 26 }, // A: Kategori
    { width: 18 }, // B: Jumlah Transaksi
    { width: 24 }, // C: Total Pengeluaran (Rp)
    { width: 16 }, // D: Persentase
  ]

  setupSheetBannerAndHeader(
    wsKategori,
    4,
    `RINGKASAN PER KATEGORI — ${cleanReportName}`,
    'Dihitung otomatis dari lembar Laporan Pengeluaran menggunakan rumus Excel',
    ['Kategori', 'Jumlah Transaksi', 'Total Pengeluaran (Rp)', 'Persentase'],
  )

  const categoryStats = EXPENSE_CATEGORIES.map((cat) => {
    const matching = transactions.filter((t) => t.category === cat)
    const totalAmount = matching.reduce((sum, t) => sum + t.total, 0)
    return { category: cat, count: matching.length, total: totalAmount }
  })
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.total - a.total)

  const firstDataRow3 = 5
  const totalRowIndex3 = firstDataRow3 + categoryStats.length

  categoryStats.forEach((entry, idx) => {
    const r = firstDataRow3 + idx
    const row = wsKategori.getRow(r)
    row.height = 24
    row.values = [
      entry.category,
      transactions.length > 0
        ? {
            formula: `COUNTIF('Laporan Pengeluaran'!$E$${firstDataRow1}:$E$${lastDataRow1},A${r})`,
            result: entry.count,
          }
        : entry.count,
      transactions.length > 0
        ? {
            formula: `SUMIF('Laporan Pengeluaran'!$E$${firstDataRow1}:$E$${lastDataRow1},A${r},'Laporan Pengeluaran'!$H$${firstDataRow1}:$H$${lastDataRow1})`,
            result: entry.total,
          }
        : entry.total,
      transactions.length > 0
        ? {
            formula: `IF($C$${totalRowIndex3}=0,0,C${r}/$C$${totalRowIndex3})`,
            result: grandTotal > 0 ? entry.total / grandTotal : 0,
          }
        : 0,
    ]
    const rowBg = idx % 2 === 1 ? EXCEL_COLORS.zebraBg : EXCEL_COLORS.whiteBg
    for (let col = 1; col <= 4; col++) {
      const cell = row.getCell(col)
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } }
      cell.font = { name: EXCEL_FONT_FAMILY, size: 10, color: { argb: EXCEL_COLORS.textPrimary } }
      applyThinBorder(cell)
    }
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
    row.getCell(1).font = { name: EXCEL_FONT_FAMILY, size: 10, bold: true, color: { argb: EXCEL_COLORS.textPrimary } }
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' }
    row.getCell(2).numFmt = INT_NUM_FMT
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(3).numFmt = RUPIAH_NUM_FMT
    row.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' }
    row.getCell(4).numFmt = PCT_NUM_FMT
  })

  const lastDataRow3 = firstDataRow3 + categoryStats.length - 1
  const totalRow3 = wsKategori.getRow(totalRowIndex3)
  totalRow3.height = 28
  totalRow3.values = [
    'TOTAL',
    categoryStats.length > 0
      ? { formula: `SUM(B${firstDataRow3}:B${lastDataRow3})`, result: transactions.length }
      : 0,
    categoryStats.length > 0
      ? { formula: `SUM(C${firstDataRow3}:C${lastDataRow3})`, result: grandTotal }
      : 0,
    categoryStats.length > 0
      ? { formula: `IF(C${totalRowIndex3}=0,0,SUM(D${firstDataRow3}:D${lastDataRow3}))`, result: 1 }
      : 0,
  ]
  for (let col = 1; col <= 4; col++) {
    const cell = totalRow3.getCell(col)
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.totalBg } }
    cell.font = { name: EXCEL_FONT_FAMILY, size: 10.5, bold: true, color: { argb: EXCEL_COLORS.totalText } }
    applyTotalBorder(cell)
  }
  totalRow3.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  totalRow3.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' }
  totalRow3.getCell(2).numFmt = INT_NUM_FMT
  totalRow3.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' }
  totalRow3.getCell(3).numFmt = RUPIAH_NUM_FMT
  totalRow3.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' }
  totalRow3.getCell(4).numFmt = PCT_NUM_FMT

  // ==================== SHEET 4: Lampiran Foto Struk ====================
  const wsFoto = workbook.addWorksheet('Lampiran Foto Struk', {
    properties: { defaultRowHeight: 24 },
  })
  wsFoto.columns = [
    { width: 6 },  // A: No
    { width: 16 }, // B: Kode Transaksi
    { width: 15 }, // C: Tanggal
    { width: 34 }, // D: Toko & Ringkasan
    { width: 20 }, // E: Total Harga (Rp)
    { width: 42 }, // F: Foto Struk Asli (~300px)
  ]

  setupSheetBannerAndHeader(
    wsFoto,
    6,
    `LAMPIRAN FOTO STRUK — ${cleanReportName}`,
    'Bukti foto nota asli yang terhubung dengan Kode Transaksi di Laporan Pengeluaran',
    ['No', 'Kode Transaksi', 'Tanggal', 'Toko & Rincian', 'Total Harga (Rp)', 'Foto Struk Asli'],
  )

  let embeddedPhotoCount = 0

  if (photoAttachments.length === 0) {
    const emptyRow = wsFoto.getRow(5)
    emptyRow.height = 40
    wsFoto.mergeCells(5, 1, 5, 6)
    const cell = wsFoto.getCell(5, 1)
    cell.value = 'Belum ada foto struk yang dilampirkan pada laporan ini.'
    cell.font = { name: EXCEL_FONT_FAMILY, size: 10.5, italic: true, color: { argb: EXCEL_COLORS.textMuted } }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    applyThinBorder(cell)
  } else {
    for (let idx = 0; idx < photoAttachments.length; idx++) {
      const att = photoAttachments[idx]
      const excelRowNum = 5 + idx
      const row = wsFoto.getRow(excelRowNum)
      const notaLabel =
        att.photoTotal > 1 ? ` (Nota ${att.photoIndex}/${att.photoTotal})` : ''
      const itemsPreview = att.trx.items
        .slice(0, 6)
        .map((it) => `• ${it.name} (${it.qty}x)`)
        .join('\n')
      const moreSuffix =
        att.trx.items.length > 6 ? `\n+ ${att.trx.items.length - 6} barang lainnya` : ''
      const infoText = `${att.trx.merchant}${notaLabel}\nKategori: ${att.trx.category}\n\n${itemsPreview}${moreSuffix}`

      row.values = [
        idx + 1,
        att.trxCode,
        formatIndonesianDate(att.trx.date),
        infoText,
        att.trx.total,
        '',
      ]

      const regImg = await registerExcelImage(att.dataUrl)
      const fotoColWidthPx = 300
      let drawHeightPx = 180
      let fittedFoto: { width: number; height: number } | null = null
      if (regImg) {
        fittedFoto = fitPhotoInBox(regImg.width, regImg.height, 260, 260)
        drawHeightPx = fittedFoto.height
        embeddedPhotoCount += 1
      } else {
        row.getCell(6).value = 'Foto tidak dapat dibaca'
      }

      // 1 px ≈ 0.75 pt; tambahkan margin atas & bawah agar bingkai foto sangat rapi
      row.height = Math.max(115, Math.round((drawHeightPx + 28) * 0.75))

      if (regImg && fittedFoto) {
        const rowHeightPx = Math.round(row.height / 0.75)
        const leftPx = Math.max(12, Math.round((fotoColWidthPx - fittedFoto.width) / 2))
        const topPx = Math.max(12, Math.round((rowHeightPx - fittedFoto.height) / 2))
        wsFoto.addImage(regImg.imageId, {
          tl: {
            nativeCol: 5,
            nativeColOff: Math.round(leftPx * EMU_PER_PX),
            nativeRow: excelRowNum - 1,
            nativeRowOff: Math.round(topPx * EMU_PER_PX),
          } as unknown as ExcelJSType.Anchor,
          ext: { width: fittedFoto.width, height: fittedFoto.height },
          editAs: 'oneCell',
        })
      }
      const rowBg = idx % 2 === 1 ? EXCEL_COLORS.zebraBg : EXCEL_COLORS.whiteBg

      for (let col = 1; col <= 6; col++) {
        const cell = row.getCell(col)
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } }
        cell.font = { name: EXCEL_FONT_FAMILY, size: 10, color: { argb: EXCEL_COLORS.textPrimary } }
        applyThinBorder(cell)
      }

      row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' }
      row.getCell(2).alignment = { vertical: 'top', horizontal: 'center' }
      row.getCell(2).font = {
        name: EXCEL_FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: EXCEL_COLORS.codeText },
      }
      row.getCell(3).alignment = { vertical: 'top', horizontal: 'center' }
      row.getCell(4).alignment = { vertical: 'top', horizontal: 'left', wrapText: true }
      row.getCell(5).alignment = { vertical: 'top', horizontal: 'right' }
      row.getCell(5).numFmt = RUPIAH_NUM_FMT
      row.getCell(5).font = {
        name: EXCEL_FONT_FAMILY,
        size: 10.5,
        bold: true,
        color: { argb: EXCEL_COLORS.textPrimary },
      }
      row.getCell(6).alignment = { vertical: 'middle', horizontal: 'center' }
    }
  }

  return { workbook, photoCount: embeddedPhotoCount }
}

/**
 * Ekspor Microsoft Excel (.xlsx) asli dengan 4 Lembar Kerja rapi,
 * warna & tabel terformat, rumus Excel, serta Lampiran Foto Struk asli.
 */
export async function exportTransactionsToExcel(
  transactions: Transaction[],
  reportName?: string,
): Promise<{ fileName: string; photoCount: number }> {
  const excelJsModule = await import('exceljs')
  const ExcelJS =
    (excelJsModule as unknown as { default?: typeof ExcelJSType }).default ||
    (excelJsModule as unknown as typeof ExcelJSType)

  const { workbook, photoCount } = await buildStyledExcelWorkbook(
    ExcelJS,
    transactions,
    reportName,
  )

  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const slug = sanitizeFileSlug(reportName)
  const fileName = `StrukPintar_${slug}${getTodayIsoDate()}.xlsx`

  const downloadUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = downloadUrl
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500)

  return { fileName, photoCount }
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
