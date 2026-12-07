import {
  EXPENSE_CATEGORIES,
  type AppSettings,
  type ExpenseCategory,
  type ExtractedReceipt,
  type ServerApiStatus,
} from '../types/receipt'
import { compressImageFileToDataUrl } from '../utils/formatters'

export const WATSONX_SYSTEM_PROMPT = `Anda adalah asisten pembukuan Indonesia bernama StrukPintar.
Tugas Anda adalah mengekstrak teks mentah hasil OCR struk belanja Indonesia menjadi JSON murni TANPA teks tambahan atau markdown.
Gunakan struktur JSON persis berikut:
{
  "merchant": "Nama Toko Bersih (contoh: Indomaret, Alfamart, Super Indo, SPBU Pertamina — JANGAN masukkan nama PT seperti PT Indomarco Prismatama atau teks Layanan Konsumen)",
  "date": "YYYY-MM-DD",
  "category": "Belanja Bulanan | Makanan & Minuman | Transportasi/BBM | Tagihan | Kesehatan | Lainnya",
  "items": [
    { "name": "Nama Barang Saja Tanpa Harga/Qty", "qty": 1, "price": 10000 }
  ],
  "total": 10000
}
Aturan penting:
1. Pada "merchant", tulis nama toko/brand singkat saja (misal "Indomaret", "Alfamart"), bukan nama PT, alamat, atau footer layanan konsumen.
2. Pada "items[].name", tulis HANYA nama barang & ukuran kemasan (misal "Sari Roti Krim Keju 72g"), JANGAN sertakan angka qty atau harga satuan di dalam nama barang.
3. Pastikan "price" (harga satuan per 1 barang, bukan subtotal) dan "total" berupa bilangan bulat Rupiah (contoh: 4500, bukan 4.500) dan tanggal berformat YYYY-MM-DD.`

export interface OcrStepResult {
  rawText: string
  usedFallback: boolean
  providerLabel: string
  fallbackNotice?: string
}

export interface LlmStepResult {
  extracted: ExtractedReceipt
  usedFallback: boolean
  providerLabel: string
  fallbackNotice?: string
}

export async function fetchServerApiStatus(): Promise<ServerApiStatus> {
  try {
    const response = await fetchWithTimeout('/api/status', { method: 'GET' }, 6000)
    if (!response.ok) return { hasOcrKey: false, hasLlmKey: false }
    const data = (await response.json()) as Partial<ServerApiStatus>
    return {
      hasOcrKey: Boolean(data.hasOcrKey),
      hasLlmKey: Boolean(data.hasLlmKey),
    }
  } catch {
    return { hasOcrKey: false, hasLlmKey: false }
  }
}

export function hasActiveApilogyKeys(
  settings: AppSettings,
  serverStatus?: ServerApiStatus,
): boolean {
  return Boolean(
    settings.apilogyOcrKey.trim() ||
      settings.apilogyLlmKey.trim() ||
      serverStatus?.hasOcrKey ||
      serverStatus?.hasLlmKey,
  )
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 18000,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'))
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      const commaIndex = dataUrl.indexOf(',')
      const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : ''
      const mimeMatch = dataUrl.match(/^data:(image\/[^;]+);/i)
      resolve({
        base64,
        mimeType: mimeMatch?.[1] || file.type || 'image/jpeg',
      })
    }
    reader.readAsDataURL(file)
  })
}

async function prepareImagePayloadForServer(
  file: File,
): Promise<{ imageBase64: string; mimeType: string; fileName: string }> {
  // Jaga ukuran di bawah batas request serverless Vercel (4,5 MB) sambil tetap menjaga ketajaman teks
  if (file.size > 2_200_000) {
    const compressedDataUrl = await compressImageFileToDataUrl(file, 1600)
    const commaIndex = compressedDataUrl.indexOf(',')
    const imageBase64 = commaIndex >= 0 ? compressedDataUrl.slice(commaIndex + 1) : ''
    if (imageBase64) {
      return {
        imageBase64,
        mimeType: 'image/jpeg',
        fileName: file.name.replace(/\.[^.]+$/, '.jpg'),
      }
    }
  }

  const { base64, mimeType } = await fileToBase64(file)
  return {
    imageBase64: base64,
    mimeType,
    fileName: file.name,
  }
}

/**
 * Tahap 1: Membaca teks struk lewat perantara server (/api/ocr -> BigVision OCR),
 * dengan cadangan pembaca lokal Tesseract.js jika server/kunci belum tersedia.
 */
export async function runBigVisionOcr(
  file: File,
  settings: AppSettings,
  presetSampleRawText?: string,
): Promise<OcrStepResult> {
  const userOcrKey = settings.apilogyOcrKey.trim()
  let serverReason: string | undefined

  try {
    const payload = await prepareImagePayloadForServer(file)
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }
    if (userOcrKey) {
      headers['x-user-api-key'] = userOcrKey
    }

    const response = await fetchWithTimeout(
      '/api/ocr',
      {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      },
      22000,
    )

    if (response.ok) {
      const json = (await response.json()) as {
        ok?: boolean
        text?: string
        providerLabel?: string
        reason?: string
      }
      if (json.ok && typeof json.text === 'string' && json.text.trim()) {
        return {
          rawText: json.text.trim(),
          usedFallback: false,
          providerLabel: json.providerLabel || 'BigVision OCR (Apilogy)',
        }
      }
      serverReason = json.reason
    }
  } catch {
    serverReason = 'network-error'
  }

  const keyWasConfigured = Boolean(userOcrKey || (serverReason && serverReason !== 'missing-key'))

  if (presetSampleRawText) {
    await delay(750)
    return {
      rawText: presetSampleRawText,
      usedFallback: true,
      providerLabel: 'Mode Lokal (Contoh Struk)',
      fallbackNotice: keyWasConfigured
        ? 'Koneksi ke server BigVision OCR sedang terkendala, contoh struk dibaca dengan Mode Lokal.'
        : 'Menggunakan Mode Lokal karena kunci API Apilogy belum diatur di server atau menu Pengaturan.',
    }
  }

  const startTime = Date.now()
  const clientText = await readReceiptImageClientSide(file)
  const elapsed = Date.now() - startTime
  if (elapsed < 700) {
    await delay(700 - elapsed)
  }

  return {
    rawText: clientText,
    usedFallback: true,
    providerLabel: 'Mode Lokal (Pembaca Struk Browser)',
    fallbackNotice: keyWasConfigured
      ? 'Server BigVision OCR tidak merespons, struk dibaca dengan pembaca lokal di browser.'
      : 'Menggunakan pembaca lokal di browser karena kunci API Apilogy belum diatur.',
  }
}

async function readReceiptImageClientSide(file: File): Promise<string> {
  try {
    const tesseractModule = await import('tesseract.js')
    const recognizePromise = tesseractModule.recognize(file, 'ind+eng')
    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), 8500),
    )
    const result = await Promise.race([recognizePromise, timeoutPromise])
    if (result && result.data && typeof result.data.text === 'string') {
      const cleaned = result.data.text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length >= 2)
        .join('\n')

      // Pastikan hasil OCR memiliki cukup teks & angka layaknya struk
      const hasDigits = /\d{3,}/.test(cleaned)
      if (cleaned.length >= 28 && hasDigits) {
        return cleaned
      }
    }
  } catch (error) {
    console.error('Pembacaan struk lokal gagal:', error)
  }

  throw new Error('Foto struk tidak terbaca. Coba foto ulang atau isi data secara manual.')
}

function normalizeCategory(raw: unknown, merchant = ''): ExpenseCategory {
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    for (const valid of EXPENSE_CATEGORIES) {
      if (valid.toLowerCase() === trimmed.toLowerCase()) return valid
    }
    const lower = trimmed.toLowerCase()
    if (lower.includes('makan') || lower.includes('minum') || lower.includes('kuliner')) {
      return 'Makanan & Minuman'
    }
    if (lower.includes('bbm') || lower.includes('trans') || lower.includes('bensin')) {
      return 'Transportasi/BBM'
    }
    if (lower.includes('tagih') || lower.includes('listrik') || lower.includes('pulsa')) {
      return 'Tagihan'
    }
    if (lower.includes('sehat') || lower.includes('obat') || lower.includes('apotek')) {
      return 'Kesehatan'
    }
    if (lower.includes('belanja') || lower.includes('harian') || lower.includes('bulanan')) {
      return 'Belanja Bulanan'
    }
  }

  return guessCategoryFromText(merchant)
}

function guessCategoryFromText(text: string): ExpenseCategory {
  const lower = text.toLowerCase()
  if (/spbu|pertamina|shell|vivo|pertamax|pertalite|solar|parkir|tol|gojek|grab|kereta/.test(lower)) {
    return 'Transportasi/BBM'
  }
  if (/apotek|kimia farma|k-24|k24|klinik|rumah sakit|obat|vitamin|guardian|watsons/.test(lower)) {
    return 'Kesehatan'
  }
  if (/pln|listrik|pdam|telkom|indihome|pulsa|token|bpjs|tagihan|internet/.test(lower)) {
    return 'Tagihan'
  }
  if (
    /indomaret|indomarco|alfamart|alfaria|alfamidi|super\s*indo|hypermart|transmart|minimarket|swalayan/.test(
      lower,
    )
  ) {
    return 'Belanja Bulanan'
  }
  if (
    /kopi|kafe|cafe|warung|resto|makan|padang|ayam|bakso|mie|pizza|burger|boba|teh|solaria|hokben|gacoan|mixue/.test(
      lower,
    )
  ) {
    return 'Makanan & Minuman'
  }
  if (/beras|minyak|susu|sabun|deterjen|sembako/.test(lower)) {
    return 'Belanja Bulanan'
  }
  return 'Lainnya'
}

function safeParseJsonReceipt(rawContent: string): ExtractedReceipt | null {
  const cleaned = rawContent
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim()

  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null
  }

  try {
    const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Record<
      string,
      unknown
    >
    const rawMerchant =
      typeof parsed.merchant === 'string' && parsed.merchant.trim()
        ? parsed.merchant.trim()
        : ''
    const merchant = normalizeMerchantName(rawMerchant)
    const date =
      typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date.trim())
        ? parsed.date.trim()
        : ''
    const rawItems = Array.isArray(parsed.items) ? parsed.items : []
    const items = rawItems
      .map((it) => {
        if (!it || typeof it !== 'object') return null
        const obj = it as Record<string, unknown>
        const rawName = typeof obj.name === 'string' ? obj.name.trim() : ''
        const name = cleanItemName(rawName)
        const qty = Math.max(1, Number(obj.qty) || 1)
        const price = Math.max(0, Math.round(Number(obj.price) || 0))
        if (!name) return null
        return { name, qty, price }
      })
      .filter((x): x is { name: string; qty: number; price: number } => Boolean(x))

    const computedSum = items.reduce((acc, item) => acc + item.qty * item.price, 0)
    const parsedTotal = Math.round(Number(parsed.total) || 0)
    const total = parsedTotal > 0 ? parsedTotal : computedSum

    if (items.length === 0 && total <= 0) return null

    return {
      merchant,
      date,
      category: normalizeCategory(parsed.category, `${merchant} ${rawContent}`),
      items,
      total,
    }
  } catch {
    return null
  }
}

interface LlmAttemptOutcome {
  extracted: ExtractedReceipt | null
  providerLabel?: string
  watsonNeedsBearer?: boolean
  reason?: string
}

async function tryApilogyLlmCall(
  rawOcrText: string,
  userApiKey: string,
): Promise<LlmAttemptOutcome> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    }
    if (userApiKey) {
      headers['x-user-api-key'] = userApiKey
    }

    const res = await fetchWithTimeout(
      '/api/llm',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          rawOcrText,
          systemPrompt: WATSONX_SYSTEM_PROMPT,
        }),
      },
      22000,
    )

    if (!res.ok) {
      return { extracted: null, reason: 'network-error' }
    }

    const data = (await res.json()) as {
      ok?: boolean
      content?: string
      providerLabel?: string
      watsonNeedsBearer?: boolean
      reason?: string
    }

    if (data.ok && typeof data.content === 'string') {
      const parsed = safeParseJsonReceipt(data.content)
      if (parsed) {
        return {
          extracted: parsed,
          providerLabel: data.providerLabel || 'Telkom LLM (Apilogy)',
        }
      }
    }

    return {
      extracted: null,
      watsonNeedsBearer: Boolean(data.watsonNeedsBearer),
      reason: data.reason,
    }
  } catch {
    return { extracted: null, reason: 'network-error' }
  }
}

/**
 * Tahap 2: Merapikan data barang & harga lewat perantara server (/api/llm -> Telkom LLM / WatsonX),
 * dengan cadangan pembacaan pola lokal di browser jika server/kunci belum tersedia.
 */
export async function runWatsonXLlmExtraction(
  rawOcrText: string,
  settings: AppSettings,
  presetExtracted?: ExtractedReceipt,
): Promise<LlmStepResult> {
  const userLlmKey = settings.apilogyLlmKey.trim()
  const outcome = await tryApilogyLlmCall(rawOcrText, userLlmKey)

  if (outcome.extracted) {
    return {
      extracted: outcome.extracted,
      usedFallback: false,
      providerLabel: outcome.providerLabel || 'Telkom LLM (Apilogy)',
    }
  }

  await delay(350)

  const keyWasConfigured = Boolean(
    userLlmKey || (outcome.reason && outcome.reason !== 'missing-key'),
  )

  const fallbackNotice = !keyWasConfigured
    ? 'Data barang & harga dirapikan dengan Mode Lokal karena kunci API LLM belum diatur.'
    : outcome.watsonNeedsBearer
      ? 'WatsonX di Apilogy meminta Bearer Token IBM tambahan (error 401). Untuk langsung jalan gunakan kunci "Telkom LLM" di Apilogy — sementara ini data dirapikan dengan Mode Lokal.'
      : 'Server LLM Apilogy tidak merespons, data dirapikan otomatis dengan Mode Lokal.'

  if (presetExtracted) {
    return {
      extracted: presetExtracted,
      usedFallback: true,
      providerLabel: 'Mode Lokal (Contoh Struk)',
      fallbackNotice,
    }
  }

  const smartExtracted = parseIndonesianReceiptText(rawOcrText)
  return {
    extracted: smartExtracted,
    usedFallback: true,
    providerLabel: 'Mode Lokal (Parser Struk)',
    fallbackNotice,
  }
}

const KNOWN_MERCHANT_BRANDS: Array<[RegExp, string]> = [
  [/indomaret\s*fresh/i, 'Indomaret Fresh'],
  [/indomaret\s*point/i, 'Indomaret Point'],
  [/indomaret|indomarco\s*prismatama/i, 'Indomaret'],
  [/alfamidi|midi\s*utama/i, 'Alfamidi'],
  [/alfamart|sumber\s*alfaria/i, 'Alfamart'],
  [/super\s*indo|lion\s*super\s*indo/i, 'Super Indo'],
  [/hypermart|matahari\s*putra\s*prima/i, 'Hypermart'],
  [/transmart/i, 'Transmart'],
  [/family\s*mart|fajar\s*mitra\s*indah/i, 'FamilyMart'],
  [/lawson\b/i, 'Lawson'],
  [/circle\s*k/i, 'Circle K'],
  [/mr\.?\s*d\.?i\.?y/i, 'MR.DIY'],
  [/pertamina|spbu\b/i, 'SPBU Pertamina'],
  [/shell\b/i, 'SPBU Shell'],
  [/apotek\s*k-?24|\bk-?24\b/i, 'Apotek K-24'],
  [/kimia\s*farma/i, 'Apotek Kimia Farma'],
  [/guardian\b/i, 'Guardian'],
  [/watsons\b/i, 'Watsons'],
  [/kopi\s*kenangan/i, 'Kopi Kenangan'],
  [/janji\s*jiwa/i, 'Kopi Janji Jiwa'],
  [/fore\s*coffee/i, 'Fore Coffee'],
  [/starbucks/i, 'Starbucks'],
  [/mixue/i, 'Mixue'],
  [/gacoan/i, 'Mie Gacoan'],
  [/solaria/i, 'Solaria'],
  [/hokben|hoka\s*hoka\s*bento/i, 'HokBen'],
  [/\bkfc\b|fast\s*food\s*indonesia/i, 'KFC'],
  [/mcdonald|rekso\s*nasional/i, "McDonald's"],
]

/**
 * Membersihkan nama toko agar rapi (misal "Indomaret", bukan "PT Indomarco Prismatama" atau "=== Layanan Konsumen Indomaret ===")
 */
export function normalizeMerchantName(rawText: string): string {
  for (const [regex, cleanBrand] of KNOWN_MERCHANT_BRANDS) {
    if (regex.test(rawText)) {
      return cleanBrand
    }
  }

  const cleaned = rawText
    .replace(/[=*_~-]{2,}/g, ' ')
    .replace(/^(pt|cv|ud|pd)\.?\s+/i, '')
    .replace(/\b(tbk|persero)\.?$/i, '')
    .replace(/\b(layanan\s*konsumen|customer\s*service|call\s*center|terima\s*kasih|selamat\s*belanja)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()

  return cleaned ? toTitleCase(cleaned) : ''
}

function normalizeOcrLineNumbers(line: string): string {
  // Rapikan spasi akibat OCR di tengah angka ribuan, contoh: "18, 000" -> "18.000", "33, 900" -> "33.900"
  let out = line.trim()
  out = out.replace(/(\d)[.,]\s+(\d{3})(?!\d)/g, '$1.$2')
  out = out.replace(/(\d)[.,]\s+(\d{3})(?!\d)/g, '$1.$2')
  return out
}

function trySplitMergedQtyAndUnitPrice(
  mergedDigits: string,
  subtotal: number,
): { qty: number; unitPrice: number } | null {
  const cleanDigits = mergedDigits.replace(/[^\d]/g, '')
  if (cleanDigits.length < 4 || subtotal <= 0) return null

  for (const qtyLen of [1, 2]) {
    if (cleanDigits.length <= qtyLen + 2) continue
    const q = parseInt(cleanDigits.slice(0, qtyLen), 10)
    const p = parseInt(cleanDigits.slice(qtyLen), 10)
    if (q >= 1 && q <= 99 && p >= 500 && q * p === subtotal) {
      return { qty: q, unitPrice: p }
    }
  }
  return null
}

const INDONESIAN_MONTHS: Record<string, string> = {
  jan: '01',
  januari: '01',
  january: '01',
  feb: '02',
  februari: '02',
  february: '02',
  mar: '03',
  maret: '03',
  march: '03',
  apr: '04',
  april: '04',
  mei: '05',
  may: '05',
  jun: '06',
  juni: '06',
  june: '06',
  jul: '07',
  juli: '07',
  july: '07',
  agu: '08',
  ags: '08',
  agustus: '08',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  okt: '10',
  oktober: '10',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  des: '12',
  desember: '12',
  dec: '12',
  december: '12',
}

function isValidReceiptDate(year: number, month: number, day: number): boolean {
  return year >= 2015 && year <= 2035 && month >= 1 && month <= 12 && day >= 1 && day <= 31
}

function extractReceiptDate(lines: string[]): string {
  const nonAddressLinesText = lines
    .filter((l) => !/^\.?\s*(jl\.?\s|jln\.?\s|jalan\s|npwp)/i.test(l))
    .join('\n')
    .replace(/\b(\d{1,4})\s*([./-])\s*(\d{1,2})\s*([./-])\s*(\d{2,4})\b/g, '$1$2$3$4$5')

  for (const match of nonAddressLinesText.matchAll(
    /\b(20\d{2})([-/.])(\d{1,2})([-/.])(\d{1,2})\b/g,
  )) {
    const y = Number(match[1])
    const m = Number(match[3])
    const d = Number(match[5])
    if (isValidReceiptDate(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
  }

  for (const match of nonAddressLinesText.matchAll(
    /\b(\d{1,2})([-/.])(\d{1,2})([-/.])(20\d{2}|\d{2})\b/g,
  )) {
    const d = Number(match[1])
    const m = Number(match[3])
    const rawY = match[5]
    const y = Number(rawY.length === 2 ? `20${rawY}` : rawY)
    if (isValidReceiptDate(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
  }

  for (const match of nonAddressLinesText.matchAll(
    /\b(\d{1,2})\s+([A-Za-z]{3,10})[.,]?\s+(20\d{2}|\d{2})\b/g,
  )) {
    const d = Number(match[1])
    const monthStr = INDONESIAN_MONTHS[match[2].toLowerCase()]
    const rawY = match[3]
    const y = Number(rawY.length === 2 ? `20${rawY}` : rawY)
    if (monthStr && isValidReceiptDate(y, Number(monthStr), d)) {
      return `${y}-${monthStr}-${String(d).padStart(2, '0')}`
    }
  }

  return ''
}

function readLabeledValue(lines: string[], index: number, labelRegex: RegExp): string {
  const line = lines[index] || ''
  const match = line.match(labelRegex)
  if (!match) return ''
  const after = line.slice((match.index ?? 0) + match[0].length).replace(/^[\s:=-]+/, '').trim()
  if (after) return after
  return (lines[index + 1] || '').trim()
}

function parseSpbuFuelReceipt(
  lines: string[],
  joinedText: string,
): { items: Array<{ name: string; qty: number; price: number }>; total: number } | null {
  const isSpbu =
    /\b(spbu|pertamina|pulau\s*\/\s*pompa|harga\s*\/\s*liter|nama\s*produk|jenis\s*bbm|biosolar|bio\s*solar|pertalite|pertamax|dexlite)\b/i.test(
      joinedText,
    )
  if (!isSpbu) return null

  let productName = ''
  let volumeStr = ''
  let pricePerLiter = 0
  let totalHarga = 0
  let cashHarga = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    // Hentikan pembacaan item bila sudah masuk catatan subsidi negara di footer
    if (/\bsubsidi\b/i.test(line)) break

    if (!productName && /\b(nama\s*produk|jenis\s*bbm|produk)\b/i.test(line)) {
      const val = readLabeledValue(lines, i, /\b(?:nama\s*produk|jenis\s*bbm|produk)\b/i)
      if (val && /[A-Za-z]{3,}/.test(val) && !/^(harga|volume|total|cash|tunai)/i.test(val)) {
        productName = cleanItemName(val)
      }
    }

    if (!volumeStr && /\b(volume|vol\.?|liter|ltr)\b/i.test(line) && !/harga\s*\/\s*l/i.test(line)) {
      const val = readLabeledValue(lines, i, /\b(?:volume|vol\.?)\b/i) || line
      const volMatch = val.match(/(\d+(?:[.,]\d+)?)/)
      if (volMatch) {
        volumeStr = volMatch[1].replace(',', '.')
      }
    }

    if (!pricePerLiter && /\bharga\s*\/\s*(?:liter|ltr|l)\b/i.test(line)) {
      const val = readLabeledValue(lines, i, /\bharga\s*\/\s*(?:liter|ltr|l)\b/i)
      const numMatch = val.match(/(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,6})/)
      if (numMatch) {
        pricePerLiter = parseRupiahNumber(numMatch[1])
      }
    }

    if (/\b(total\s*harga|total\s*bayar|grand\s*total|total)\b/i.test(line)) {
      if (!/total\s*(item|qty|diskon|hemat)/i.test(line)) {
        const val = readLabeledValue(
          lines,
          i,
          /\b(?:total\s*harga|total\s*bayar|grand\s*total|total)\b/i,
        )
        const numMatch = val.match(/(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,8})/)
        if (numMatch) {
          const parsed = parseRupiahNumber(numMatch[1])
          if (parsed > 0) totalHarga = parsed
        }
      }
    }

    if (/\b(cash|tunai|bayar)\b/i.test(line)) {
      const val = readLabeledValue(lines, i, /\b(?:cash|tunai|bayar)\b/i)
      const numMatch = val.match(/(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,8})/)
      if (numMatch) {
        const parsed = parseRupiahNumber(numMatch[1])
        if (parsed > 0) cashHarga = parsed
      }
    }
  }

  if (!productName) {
    const preSubsidyText = joinedText.split(/\bsubsidi\b/i)[0] || joinedText
    const knownFuel = preSubsidyText.match(
      /\b(bio\s*solar|biosolar|pertamax\s*turbo|pertamax\s*green|pertamax|pertalite|pertamina\s*dex|dexlite|solar|shell\s*v-?power|shell\s*super|revvo\s*\d+)\b/i,
    )
    if (knownFuel) {
      productName = cleanItemName(knownFuel[1])
    }
  }

  let finalTotal = totalHarga || cashHarga
  if (finalTotal === 0 && volumeStr && pricePerLiter > 0) {
    const numericVol = parseFloat(volumeStr)
    if (Number.isFinite(numericVol) && numericVol > 0) {
      finalTotal = Math.round(numericVol * pricePerLiter)
    }
  }

  if (!productName && finalTotal <= 0) return null

  const items: Array<{ name: string; qty: number; price: number }> = []
  if (productName && finalTotal > 0) {
    const label = volumeStr ? `${productName} (${volumeStr} L)` : productName
    items.push({ name: label, qty: 1, price: finalTotal })
  }

  return { items, total: finalTotal }
}

/**
 * Parser cerdas teks struk belanja Indonesia untuk Mode Pintar Otomatis
 */
export function parseIndonesianReceiptText(rawText: string): ExtractedReceipt {
  const lines = rawText
    .split(/\r?\n/)
    .map(normalizeOcrLineNumbers)
    .filter(Boolean)

  const joinedText = lines.join('\n')

  // 1. Deteksi Nama Toko / Merchant yang bersih (prioritaskan brand resmi, hindari PT / alamat / footer)
  let merchant = ''
  for (const [regex, cleanBrand] of KNOWN_MERCHANT_BRANDS) {
    if (regex.test(joinedText)) {
      merchant = cleanBrand
      break
    }
  }

  if (!merchant) {
    const headerNoiseRegex =
      /^(pt\.?\s|cv\.?\s|ud\.?\s|jl\.?\s|jln\.?\s|jalan\s|km\.?\s?\d|rt\.?\s?\d|rw\.?\s?\d|kec\.|kel\.|kota\s|kab\.|npwp|telp|tlp|hp\s*:|wa\s*:|call\s|sms\s|email|www\.|http|tgl|tanggal|no\s*[:.]|bon\s*[:.]|nota|struk|kasir|ksr|meja|layanan|info\s*lengkap|terima\s*kasih|selamat|[=*_-]{2,})/i

    const topLines = lines.slice(0, 7)
    const candidateHeader = topLines.find(
      (l) =>
        l.length >= 3 &&
        l.length <= 40 &&
        /[A-Za-z]{3,}/.test(l) &&
        !headerNoiseRegex.test(l) &&
        !/\d{2}[./-]\d{2}[./-]\d{2,4}/.test(l) &&
        !/^\d+$/.test(l),
    )

    merchant = candidateHeader
      ? normalizeMerchantName(candidateHeader)
      : ''
  }

  // 2. Deteksi Tanggal Belanja (mendukung spasi OCR, pemisah beragam, dan nama bulan)
  const detectedDate = extractReceiptDate(lines)

  // 2b. Khusus struk SPBU / BBM (Pertamina, Shell, dll) yang memakai format Nama Produk / Volume / Total Harga
  const spbuParsed = parseSpbuFuelReceipt(lines, joinedText)
  if (spbuParsed && (spbuParsed.items.length > 0 || spbuParsed.total > 0)) {
    return {
      merchant,
      date: detectedDate,
      category: guessCategoryFromText(`${merchant}\n${joinedText}`),
      items: spbuParsed.items,
      total: spbuParsed.total,
    }
  }

  // 3. Deteksi Daftar Barang & Harga (memisahkan Nama Barang, Qty, Harga Satuan, dan Subtotal)
  const items: Array<{ name: string; qty: number; price: number }> = []
  const skipLineRegex =
    /(?:^|\b)(total|grand\s*total|sub\s*total|harga\s*jual|tunai|cash|kembali|change|debit|kredit|qris|gopay|ovo|dana|shopeepay|bayar|ppn|dpp|pajak|diskon|potongan|voucher|vc\s|anda\s*hemat|hemat|terima\s*kasih|layanan\s*konsumen|selamat\s*belanja|info\s*lengkap|call\s*\d|sms\s*:?\s*\d|email\s*:|www\.|http|npwp|tgl|tanggal|kasir|ksr|bon\s*:|no\.?\s*order|order\s*no|no\s*:)/i

  const addressAnywhereRegex =
    /\b(jl\.?|jln\.?|jalan|kel\.?|kelurahan|kec\.?|kecamatan|kab\.?|kabupaten|provinsi|rt\.?\s*\d|rw\.?\s*\d|kode\s*pos)\b/i

  const summaryStopRegex =
    /^\s*(harga\s*jual|sub\s*total|grand\s*total|total\s*:|total\s+belanja|total\s+pembayaran|tunai\s*:|kembali\s*:|ppn\b|terima\s*kasih|======\s*layanan)/i

  // Jika ada baris waktu/kasir di bagian atas struk (misal "07.11.20-15:45 2.1.75 45172/DESI"), barang pasti mulai setelah baris tersebut
  let itemStartIndex = 0
  for (let idx = 0; idx < Math.min(lines.length, 10); idx++) {
    if (/\d{1,2}[./-]\s*\d{1,2}[./-]\s*\d{2,4}.*\d{1,2}:\d{2}/.test(lines[idx])) {
      itemStartIndex = idx + 1
    }
  }

  for (let i = itemStartIndex; i < lines.length; i++) {
    const line = lines[i]
    if (items.length > 0 && summaryStopRegex.test(line)) {
      break
    }
    if (/^[=*_.-]{2,}/.test(line) || skipLineRegex.test(line)) continue
    if (addressAnywhereRegex.test(line)) continue
    // Lewati kode pos berulang seperti "44163, 44163"
    if (/\b\d{5}\s*,\s*\d{5}\b/.test(line)) continue
    // Lewati baris tanggal/jam kasir seperti "14.09.16-06:46 2.0.31 914115/ALIA"
    if (/\d{1,2}[./-]\s*\d{1,2}[./-]\s*\d{2,4}.*\d{1,2}:\d{2}/.test(line)) continue
    // Lewati baris nama PT / alamat di awal baris
    if (/^\.?\s*(pt\.?\s|cv\.?\s|jl\.?\s|jln\.?\s|jalan\s|km\.?\s?\d)/i.test(line)) continue

    // Pola 1: Satu baris dengan tanda 'x' atau '@' ("INDOMIE GORENG 4 x 3.200 12.800")
    const inlineWithX = line.match(
      /^(.+?)\s+(\d{1,3})\s*[xX@*]\s*(?:Rp\.?\s*)?([\d.,]+)(?:\s+(?:Rp\.?\s*)?[\d.,]+)?$/,
    )
    if (inlineWithX) {
      const name = cleanItemName(inlineWithX[1])
      const qty = Math.max(1, parseInt(inlineWithX[2], 10) || 1)
      const unitPrice = parseRupiahNumber(inlineWithX[3])
      if (name && unitPrice >= 100 && unitPrice <= 50_000_000) {
        items.push({ name, qty, price: unitPrice })
        continue
      }
    }

    // Pola 2: Format Minimarket 1 baris TANPA 'x' ("S/ROTI KRIM KEJU 72G  4  4500  18.000")
    const inlineNoX = line.match(
      /^(.+?)\s+(\d{1,3})\s+(?:Rp\.?\s*)?([\d.,]+)\s+(?:Rp\.?\s*)?([\d.,]+)$/,
    )
    if (inlineNoX && /[A-Za-z]{2,}/.test(inlineNoX[1])) {
      const name = cleanItemName(inlineNoX[1])
      const qty = parseInt(inlineNoX[2], 10) || 0
      const unitPrice = parseRupiahNumber(inlineNoX[3])
      const subtotal = parseRupiahNumber(inlineNoX[4])
      const isConsistent =
        qty >= 1 &&
        qty <= 200 &&
        unitPrice >= 100 &&
        subtotal >= unitPrice &&
        Math.abs(qty * unitPrice - subtotal) <= Math.max(500, subtotal * 0.05)

      if (name && isConsistent) {
        items.push({ name, qty, price: unitPrice })
        continue
      }
    }

    // Pola 3: Antisipasi OCR yang menempelkan Qty & Harga Satuan ("CIMORY MIX BERRY 225  18500  8.500")
    const inlineTwoNums = line.match(
      /^([^,]+?)\s+(?:Rp\.?\s*)?([\d.,]+)\s+(?:Rp\.?\s*)?([\d.,]+)$/,
    )
    if (inlineTwoNums && /[A-Za-z]{2,}/.test(inlineTwoNums[1])) {
      const rawNamePart = inlineTwoNums[1]
      const firstNumRaw = inlineTwoNums[2].replace(/,$/, '')
      const secondNum = parseRupiahNumber(inlineTwoNums[3])

      if (secondNum >= 100 && secondNum <= 50_000_000) {
        const splitMerged = trySplitMergedQtyAndUnitPrice(firstNumRaw, secondNum)
        if (splitMerged) {
          const name = cleanItemName(rawNamePart)
          if (name) {
            items.push({
              name,
              qty: splitMerged.qty,
              price: splitMerged.unitPrice,
            })
            continue
          }
        }

        const firstNum = parseRupiahNumber(firstNumRaw)
        if (firstNum === secondNum && firstNum >= 500 && firstNum % 50 === 0) {
          const name = cleanItemName(rawNamePart)
          if (name) {
            items.push({ name, qty: 1, price: firstNum })
            continue
          }
        }
      }
    }

    // Pola 4: Format 2 baris khas minimarket (Baris i: NAMA BARANG, Baris i+1: "2 x 19.500 39.000" atau "2 19.500 39.000")
    const nextLine = lines[i + 1] || ''
    const nextQtyPrice = nextLine.match(
      /^\s*(\d{1,3})\s*(?:[xX@*]\s*)?(?:Rp\.?\s*)?([\d.,]+)(?:\s+(?:Rp\.?\s*)?([\d.,]+))?\s*$/,
    )
    if (
      nextQtyPrice &&
      /[A-Za-z]{3,}/.test(line) &&
      !skipLineRegex.test(nextLine) &&
      !addressAnywhereRegex.test(line) &&
      line !== lines[0]
    ) {
      const qty = Math.max(1, parseInt(nextQtyPrice[1], 10) || 1)
      const unitPrice = parseRupiahNumber(nextQtyPrice[2])
      const sub = nextQtyPrice[3] ? parseRupiahNumber(nextQtyPrice[3]) : qty * unitPrice
      if (
        unitPrice >= 500 &&
        unitPrice <= 50_000_000 &&
        Math.abs(qty * unitPrice - sub) <= Math.max(500, sub * 0.05)
      ) {
        const name = cleanItemName(line)
        if (name) {
          items.push({ name, qty, price: unitPrice })
          i += 1
          continue
        }
      }
    }

    // Pola 4b: Format 3-4 baris hasil BigVision OCR (Baris i: NAMA BARANG, i+1: "2", i+2: "8.500", i+3: "17.000")
    const linePlus2 = lines[i + 2] || ''
    const linePlus3 = lines[i + 3] || ''
    if (
      /^[A-Za-z]/.test(line) &&
      /[A-Za-z]{3,}/.test(line) &&
      !/^\d+$/.test(line) &&
      !addressAnywhereRegex.test(line) &&
      line !== lines[0] &&
      /^\d{1,3}$/.test(nextLine) &&
      /^(?:Rp\.?\s*)?[\d.,]+$/.test(linePlus2) &&
      /^(?:Rp\.?\s*)?[\d.,]+$/.test(linePlus3)
    ) {
      const qty = parseInt(nextLine, 10) || 0
      const unitPrice = parseRupiahNumber(linePlus2)
      const sub = parseRupiahNumber(linePlus3)
      if (
        qty >= 1 &&
        qty <= 200 &&
        unitPrice >= 100 &&
        unitPrice <= 50_000_000 &&
        Math.abs(qty * unitPrice - sub) <= Math.max(500, sub * 0.05)
      ) {
        const name = cleanItemName(line)
        if (name) {
          items.push({ name, qty, price: unitPrice })
          i += 3
          continue
        }
      }
    }

    // Pola 5: Satu baris sederhana "NAMA BARANG   25.000" (tanpa kurung diskon)
    if (!/\([\d.,]+\)\s*$/.test(line)) {
      const singlePriceLine = line.match(
        /^([A-Za-z][A-Za-z0-9\s/&().-]{2,40}?)\s+(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7})$/,
      )
      if (singlePriceLine && !skipLineRegex.test(singlePriceLine[1])) {
        const name = cleanItemName(singlePriceLine[1])
        const price = parseRupiahNumber(singlePriceLine[2])
        if (name && price >= 1000 && price <= 50_000_000 && price % 50 === 0) {
          items.push({ name, qty: 1, price })
        }
      }
    }

    // Pola 6: Baris dengan nama saja tanpa qty/harga jika baris berikutnya hanya harga ("NAMA BARANG" diikuti "Rp 25.000")
    if (
      /^[A-Za-z]/.test(line) &&
      /[A-Za-z]{3,}/.test(line) &&
      !line.trim().endsWith(':') &&
      !/\b(shift|waktu|jam|pompa|pulau|trans|plat|odo|operator|harga\s*\/\s*l|volume|subsidi|spbu|rest\s*area)\b/i.test(
        line,
      ) &&
      !skipLineRegex.test(line) &&
      !addressAnywhereRegex.test(line) &&
      line !== lines[0]
    ) {
      const nextLineOnly = (lines[i + 1] || '').trim()
      const isNextLinePrice = /^(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7})$/.test(nextLineOnly)
      if (isNextLinePrice) {
        const price = parseRupiahNumber(nextLineOnly)
        if (price >= 1000 && price <= 50_000_000 && (price % 50 === 0 || /^Rp/i.test(nextLineOnly))) {
          const name = cleanItemName(line)
          if (name) {
            items.push({ name, qty: 1, price })
            i += 1
            continue
          }
        }
      }
    }
  }

  // 4. Deteksi Total Akhir pada struk (termasuk pemulihan otomatis jika angka TOTAL pudar di lipatan kertas atau terpisah ke baris berikutnya)
  let detectedTotal = 0
  let tunaiAmount = 0
  let kembaliAmount = -1
  let discountSum = 0
  const standalonePriceRegex = /^(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,8})\s*$/

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const nextLine = (lines[i + 1] || '').trim()

    if (/(?:^|\b)(grand\s*total|total\s*belanja|total\s*pembayaran|total\s*harga|total\s*akhir|total\s*bayar|total)\b/i.test(line)) {
      if (!/total\s*(item|qty|diskon|hemat)/i.test(line)) {
        const numMatch = line.match(/(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,8})\s*$/)
        const nextMatch = !numMatch ? nextLine.match(standalonePriceRegex) : null
        const matched = numMatch || nextMatch
        if (matched) {
          const val = parseRupiahNumber(matched[1])
          if (val > 0) detectedTotal = val
        }
      }
    }

    if (/\b(tunai|cash)\b/i.test(line)) {
      const m = line.match(/(\d{1,3}(?:[.,]\d{3})+|\d{4,8})\s*$/)
      const nextM = !m ? nextLine.match(standalonePriceRegex) : null
      const matched = m || nextM
      if (matched) tunaiAmount = parseRupiahNumber(matched[1])
    }

    if (/\b(kembali|change)\b/i.test(line)) {
      const m = line.match(/(\d{1,3}(?:[.,]\d{3})+|\d{3,8})\s*$/)
      const nextM = !m ? nextLine.match(/^(?:Rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{3,8})\s*$/) : null
      const matched = m || nextM
      if (matched) kembaliAmount = parseRupiahNumber(matched[1])
    }

    const parenDiscount = line.match(/\(\s*(\d{1,3}(?:[.,]\d{3})+|\d{3,7})\s*\)\s*$/)
    if (parenDiscount) {
      const dVal = parseRupiahNumber(parenDiscount[1])
      if (dVal >= 100) discountSum += dVal
    }
  }

  const itemsSum = items.reduce((sum, it) => sum + it.qty * it.price, 0)

  if (detectedTotal === 0) {
    if (
      tunaiAmount > 0 &&
      kembaliAmount >= 0 &&
      tunaiAmount > kembaliAmount &&
      (itemsSum === 0 || tunaiAmount - kembaliAmount <= itemsSum * 1.15)
    ) {
      detectedTotal = tunaiAmount - kembaliAmount
    } else if (
      tunaiAmount > 0 &&
      kembaliAmount === -1 &&
      (itemsSum === 0 || Math.abs(tunaiAmount - itemsSum) <= Math.max(500, itemsSum * 0.15))
    ) {
      detectedTotal = tunaiAmount
    } else if (itemsSum > 0 && discountSum > 0 && discountSum < itemsSum) {
      detectedTotal = itemsSum - discountSum
    }
  }

  return {
    merchant,
    date: detectedDate,
    category: guessCategoryFromText(`${merchant}\n${joinedText}`),
    items,
    total: detectedTotal > 0 ? detectedTotal : itemsSum,
  }
}

function parseRupiahNumber(raw: string): number {
  const trimmed = raw.trim()
  // Hilangkan desimal ",00" di belakang bila ada
  const withoutCents = trimmed.replace(/[.,]00$/, '')
  const digitsOnly = withoutCents.replace(/[^\d]/g, '')
  return parseInt(digitsOnly, 10) || 0
}

function cleanItemName(raw: string): string {
  const cleaned = raw
    .replace(/^[\d#*-]+\s+/, '')
    // Bersihkan sisa qty & harga satuan di ujung nama barang jika masih terbawa OCR
    .replace(/\s+\d{1,2}\s*[xX@*]?\s*\d{1,3}(?:[.,]\d{3})+\s*$/, '')
    .replace(/\s+\d{1,2}\s+\d{4,7}\s*$/, '')
    .replace(/[=*_~]{2,}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return toTitleCase(cleaned)
}

function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .replace(/(?:^|[\s/(-])([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Pt|Cv|Tbk|Idm|Spbu|Bbm|Qris|Bca|Ff|Uht)\b/gi, (m) => m.toUpperCase())
}
