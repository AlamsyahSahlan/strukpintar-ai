export const EXPENSE_CATEGORIES = [
  'Belanja Bulanan',
  'Makanan & Minuman',
  'Transportasi/BBM',
  'Tagihan',
  'Kesehatan',
  'Lainnya',
] as const

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export interface ReceiptItem {
  id: string
  name: string
  qty: number
  price: number
}

export interface ExtractedReceipt {
  merchant: string
  date: string // YYYY-MM-DD
  category: ExpenseCategory
  items: Array<{
    name: string
    qty: number
    price: number
  }>
  total: number
}

export interface ScannedReceiptAttachment {
  id: string
  fileName: string
  dataUrl: string
  merchant: string
  total: number
  itemCount: number
}

export interface Transaction {
  id: string
  merchant: string
  date: string // YYYY-MM-DD
  category: ExpenseCategory
  items: ReceiptItem[]
  total: number
  rawOcrText?: string
  receiptImageDataUrl?: string
  receiptImages?: string[]
  notaCount?: number
  sourceMode?: 'apilogy' | 'smart-fallback' | 'manual'
  isSample?: boolean
  createdAt: string
}

export interface ServerApiStatus {
  hasOcrKey: boolean
  hasLlmKey: boolean
}

export interface ExpenseReport {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  transactions: Transaction[]
}

export interface AppSettings {
  apilogyOcrKey: string
  apilogyLlmKey: string
}

export type ProcessingStageStatus = 'idle' | 'loading' | 'done'

export interface ProcessingState {
  isProcessing: boolean
  ocrStage: ProcessingStageStatus
  llmStage: ProcessingStageStatus
  usedFallbackMode: boolean
  fallbackReason?: string
  ocrProviderLabel: string
  llmProviderLabel: string
}

export type SampleReceiptKey = 'indomaret' | 'alfamart' | 'kafe'
