import type { ExpenseCategory, ReceiptItem } from '../types/receipt'

export function formatRupiah(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(safeAmount)
}

export function formatNumberDots(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0
  return new Intl.NumberFormat('id-ID').format(safeAmount)
}

export function parseNumberDots(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '')
  return digits ? parseInt(digits, 10) : 0
}

export function formatShortRupiah(amount: number): string {
  if (amount >= 1_000_000) {
    const val = (amount / 1_000_000).toFixed(amount % 1_000_000 === 0 ? 0 : 1)
    return `Rp ${val.replace('.', ',')} jt`
  }
  if (amount >= 1_000) {
    return `Rp ${Math.round(amount / 1_000)} rb`
  }
  return formatRupiah(amount)
}

export function formatIndonesianDate(isoDate: string): string {
  if (!isoDate) return '-'
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate
  const date = new Date(parts[0], parts[1] - 1, parts[2])
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function getTodayIsoDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getRecentCurrentMonthDate(daysAgo: number): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  const targetDay = Math.max(1, now.getDate() - daysAgo)
  const d = new Date(year, month, targetDay)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function createItemId(): string {
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function createTransactionId(): string {
  return `trx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'Belanja Bulanan': '#0F4C5C',
  'Makanan & Minuman': '#D97706',
  'Transportasi/BBM': '#C2410C',
  'Tagihan': '#4D7C0F',
  'Kesehatan': '#BE123C',
  'Lainnya': '#57534E',
}

export const CATEGORY_BADGE_CLASSES: Record<ExpenseCategory, string> = {
  'Belanja Bulanan': 'bg-[#E6F1F4] text-[#0F4C5C] border-[#BBD6DD]',
  'Makanan & Minuman': 'bg-[#FEF3C7] text-[#92400E] border-[#F6D379]',
  'Transportasi/BBM': 'bg-[#FFEDD5] text-[#9A3412] border-[#FDBA74]',
  'Tagihan': 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264]',
  'Kesehatan': 'bg-[#FFE4E6] text-[#9F1239] border-[#FDA4AF]',
  'Lainnya': 'bg-[#F0ECE3] text-[#44403C] border-[#D6D0C4]',
}

export async function compressImageFileToDataUrl(file: File, maxWidth = 760): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => resolve(String(reader.result || ''))
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(String(reader.result || ''))
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export function dataUrlToFile(dataUrl: string, filename: string): File {
  const parts = dataUrl.split(',')
  const mimeMatch = parts[0]?.match(/:(.*?);/)
  const mime = mimeMatch ? mimeMatch[1] : 'image/png'
  const binaryStr = atob(parts[1] || '')
  const len = binaryStr.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i)
  }
  return new File([bytes], filename, { type: mime })
}

export interface VisualReceiptSpec {
  merchantTitle: string
  merchantSubtitle: string
  addressLine: string
  accentColor: string
  receiptNo: string
  cashier: string
  date: string
  time: string
  items: Array<Pick<ReceiptItem, 'name' | 'qty' | 'price'>>
  total: number
  paymentMethod: string
  footerNote: string
}

export function renderReceiptImageDataUrl(spec: VisualReceiptSpec): string {
  if (typeof document === 'undefined') return ''
  const width = 460
  const baseHeight = 330
  const itemRowHeight = 40
  const height = baseHeight + spec.items.length * itemRowHeight

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  // Subtle thermal paper background
  ctx.fillStyle = '#FCFBF7'
  ctx.fillRect(0, 0, width, height)

  // Top decorative accent bar
  ctx.fillStyle = spec.accentColor
  ctx.fillRect(0, 0, width, 10)

  // Zigzag paper tear top & bottom subtle shadow border
  ctx.strokeStyle = '#E2E8F0'
  ctx.lineWidth = 2
  ctx.strokeRect(10, 14, width - 20, height - 24)

  const centerX = width / 2
  let y = 48

  ctx.fillStyle = '#0F172A'
  ctx.font = 'bold 20px "Courier New", Courier, monospace'
  ctx.textAlign = 'center'
  ctx.fillText(spec.merchantTitle, centerX, y)

  y += 22
  ctx.fillStyle = '#334155'
  ctx.font = 'bold 13px "Courier New", Courier, monospace'
  ctx.fillText(spec.merchantSubtitle, centerX, y)

  y += 18
  ctx.fillStyle = '#64748B'
  ctx.font = '12px "Courier New", Courier, monospace'
  ctx.fillText(spec.addressLine, centerX, y)

  y += 18
  drawDashedDivider(ctx, 28, width - 28, y)

  y += 20
  ctx.textAlign = 'left'
  ctx.fillStyle = '#334155'
  ctx.font = '12px "Courier New", Courier, monospace'
  ctx.fillText(`TGL : ${spec.date} ${spec.time}`, 28, y)
  ctx.textAlign = 'right'
  ctx.fillText(`KSR: ${spec.cashier}`, width - 28, y)

  y += 18
  ctx.textAlign = 'left'
  ctx.fillText(`NO  : ${spec.receiptNo}`, 28, y)

  y += 14
  drawDashedDivider(ctx, 28, width - 28, y)

  // Items
  for (const item of spec.items) {
    y += 21
    ctx.textAlign = 'left'
    ctx.fillStyle = '#0F172A'
    ctx.font = 'bold 13px "Courier New", Courier, monospace'
    ctx.fillText(item.name.slice(0, 32).toUpperCase(), 28, y)

    y += 17
    const subtotal = item.qty * item.price
    ctx.fillStyle = '#475569'
    ctx.font = '12px "Courier New", Courier, monospace'
    ctx.fillText(
      `  ${item.qty} x ${new Intl.NumberFormat('id-ID').format(item.price)}`,
      28,
      y,
    )
    ctx.textAlign = 'right'
    ctx.fillStyle = '#0F172A'
    ctx.fillText(new Intl.NumberFormat('id-ID').format(subtotal), width - 28, y)
  }

  y += 16
  drawDashedDivider(ctx, 28, width - 28, y)

  y += 26
  ctx.textAlign = 'left'
  ctx.fillStyle = '#0F172A'
  ctx.font = 'bold 16px "Courier New", Courier, monospace'
  ctx.fillText('TOTAL BELANJA', 28, y)
  ctx.textAlign = 'right'
  ctx.fillText(`Rp ${new Intl.NumberFormat('id-ID').format(spec.total)}`, width - 28, y)

  y += 22
  ctx.textAlign = 'left'
  ctx.fillStyle = '#475569'
  ctx.font = '12px "Courier New", Courier, monospace'
  ctx.fillText(`PEMBAYARAN (${spec.paymentMethod})`, 28, y)
  ctx.textAlign = 'right'
  ctx.fillText(`Rp ${new Intl.NumberFormat('id-ID').format(spec.total)}`, width - 28, y)

  y += 18
  drawDashedDivider(ctx, 28, width - 28, y)

  y += 24
  ctx.textAlign = 'center'
  ctx.fillStyle = '#475569'
  ctx.font = '12px "Courier New", Courier, monospace'
  ctx.fillText(spec.footerNote, centerX, y)

  y += 18
  ctx.fillStyle = '#94A3B8'
  ctx.font = '11px "Courier New", Courier, monospace'
  ctx.fillText('HARGA SUDAH TERMASUK PPN', centerX, y)

  return canvas.toDataURL('image/png')
}

function drawDashedDivider(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
) {
  ctx.save()
  ctx.strokeStyle = '#94A3B8'
  ctx.lineWidth = 1
  ctx.setLineDash([5, 4])
  ctx.beginPath()
  ctx.moveTo(x1, y)
  ctx.lineTo(x2, y)
  ctx.stroke()
  ctx.restore()
}
