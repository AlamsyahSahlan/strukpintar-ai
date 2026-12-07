import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import ExcelJS from 'exceljs'
import * as XLSX from 'xlsx'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})
after(() => server.close())

const {
  buildStyledExcelWorkbook,
  buildTransactionsWorkbook,
  parseTransactionsFromWorkbook,
  mergeImportedTransactions,
  saveReportsToStorage,
} = await server.ssrLoadModule('/src/services/storageAndExportService.ts')

// 1x1 PNG valid untuk menguji penyematan foto struk di Excel
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

const sampleTransactions = [
  {
    id: 't-morning',
    merchant: 'Indomaret Sudirman',
    date: '2026-12-04',
    category: 'Belanja Bulanan',
    items: [
      { id: 'i1', name: 'Susu Ultra 1L', qty: 2, price: 19500 },
      { id: 'i2', name: 'Roti Tawar', qty: 1, price: 16500 },
    ],
    total: 55500,
    createdAt: '2026-12-04T08:00:00.000Z',
  },
  {
    id: 't-evening',
    merchant: 'Indomaret Sudirman',
    date: '2026-12-04',
    category: 'Belanja Bulanan',
    items: [
      { id: 'i3', name: 'Air Mineral 600ml', qty: 2, price: 4000 },
      { id: 'i4', name: 'Kopi Botol', qty: 1, price: 12000 },
    ],
    // Total setelah diskon Rp 2.000
    total: 18000,
    createdAt: '2026-12-04T19:00:00.000Z',
  },
  {
    id: 't-bbm',
    merchant: 'SPBU Pertamina',
    date: '2026-12-03',
    category: 'Transportasi/BBM',
    items: [{ id: 'i5', name: 'Pertamax 10L', qty: 10, price: 13000 }],
    total: 130000,
    createdAt: '2026-12-03T10:00:00.000Z',
  },
]

test('ekspor Excel membuat 3 sheet rapi, rumus valid, tinggi baris sesuai item, dan kode transaksi unik', () => {
  const wb = buildTransactionsWorkbook(XLSX, sampleTransactions, 'Belanja Desember')
  assert.deepEqual(wb.SheetNames, [
    'Laporan Pengeluaran',
    'Rincian Per Barang',
    'Ringkasan Kategori',
  ])

  const ws1 = wb.Sheets['Laporan Pengeluaran']
  assert.equal(ws1['A1'].v, 'LAPORAN PENGELUARAN — Belanja Desember')
  assert.equal(ws1['B4'].v, 'Kode Transaksi')
  assert.equal(ws1['B5'].v, 'TRX-001')
  assert.equal(ws1['B6'].v, 'TRX-002')
  assert.equal(ws1['B7'].v, 'TRX-003')
  // Rumus total di baris 8 (header di baris 4, data di baris 5..7)
  assert.equal(ws1['H8'].f, 'SUM(H5:H7)')
  assert.equal(ws1['H8'].v, 203500)
  // Daftar barang memakai baris baru per item & tinggi baris disesuaikan
  assert.match(ws1['G5'].v, /\n/)
  assert.ok(ws1['!rows'][4].hpt >= 40)
  assert.equal(ws1['!autofilter'].ref, 'A4:H7')

  const ws2 = wb.Sheets['Rincian Per Barang']
  assert.equal(ws2['B5'].v, 'TRX-001')
  assert.equal(ws2['B7'].v, 'TRX-002')
  assert.equal(ws2['I5'].f, 'G5*H5')
  // Total rincian (205.500) vs total akhir setelah diskon (-2.000 -> 203.500)
  assert.equal(ws2['I10'].f, 'SUM(I5:I9)')
  assert.equal(ws2['I10'].v, 205500)
  assert.equal(ws2['I11'].v, -2000)
  assert.equal(ws2['I12'].f, 'I10+I11')
  assert.equal(ws2['I12'].v, 203500)

  const ws3 = wb.Sheets['Ringkasan Kategori']
  assert.equal(ws3['B5'].f, "COUNTIF('Laporan Pengeluaran'!$E$5:$E$7,A5)")
  assert.equal(
    ws3['C5'].f,
    "SUMIF('Laporan Pengeluaran'!$E$5:$E$7,A5,'Laporan Pengeluaran'!$H$5:$H$7)",
  )
})

test('impor ulang Excel menjaga transaksi berbeda di toko & tanggal yang sama tetap terpisah', () => {
  const wb = buildTransactionsWorkbook(XLSX, sampleTransactions, 'Belanja Desember')
  const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' })
  const reloaded = XLSX.read(buffer, { type: 'array' })

  const { transactions } = parseTransactionsFromWorkbook(
    XLSX,
    reloaded,
    'StrukPintar_Belanja_Desember_2026-12-04.xlsx',
  )

  assert.equal(transactions.length, 3)
  assert.equal(transactions[0].merchant, 'Indomaret Sudirman')
  assert.equal(transactions[0].total, 55500)
  assert.equal(transactions[0].items.length, 2)

  // Transaksi sore di toko, tanggal, dan kategori yang sama tetap terpisah & total setelah diskon tetap 18.000
  assert.equal(transactions[1].merchant, 'Indomaret Sudirman')
  assert.equal(transactions[1].total, 18000)
  assert.equal(transactions[1].items.length, 2)

  assert.equal(transactions[2].merchant, 'SPBU Pertamina')
  assert.equal(transactions[2].total, 130000)
})

test('impor format Excel lama (tanpa baris judul & tanpa Kode Transaksi) tetap tidak menggabungkan transaksi berbeda', () => {
  const wb = XLSX.utils.book_new()
  const wsLaporan = XLSX.utils.aoa_to_sheet([
    ['No', 'Tanggal', 'Nama Toko', 'Kategori', 'Daftar Barang', 'Total Harga (Rp)'],
    [1, '4 Des 2026', 'Indomaret', 'Belanja Bulanan', 'Susu (1 x Rp 20.000)', 20000],
    [2, '4 Des 2026', 'Indomaret', 'Belanja Bulanan', 'Roti (1 x Rp 30.000)', 30000],
    ['', '', '', '', 'TOTAL PENGELUARAN', 50000],
  ])
  XLSX.utils.book_append_sheet(wb, wsLaporan, 'Laporan Pengeluaran')

  const { transactions } = parseTransactionsFromWorkbook(XLSX, wb, 'laporan-lama.xlsx')
  assert.equal(transactions.length, 2)
  assert.equal(transactions[0].total, 20000)
  assert.equal(transactions[1].total, 30000)
})

test('mergeImportedTransactions membedakan dua struk dengan toko, tanggal, dan total sama tetapi barang berbeda', () => {
  const existing = [
    {
      id: 'e1',
      merchant: 'Indomaret',
      date: '2026-12-04',
      category: 'Belanja Bulanan',
      items: [{ id: 'a', name: 'Susu', qty: 1, price: 20000 }],
      total: 20000,
      createdAt: '2026-12-04T08:00:00.000Z',
    },
  ]
  const incoming = [
    // Duplikat persis -> dilewati
    {
      id: 'n1',
      merchant: 'Indomaret',
      date: '2026-12-04',
      category: 'Belanja Bulanan',
      items: [{ id: 'b', name: 'Susu', qty: 1, price: 20000 }],
      total: 20000,
      createdAt: '2026-12-04T08:00:00.000Z',
    },
    // Barang berbeda -> tetap ditambahkan
    {
      id: 'n2',
      merchant: 'Indomaret',
      date: '2026-12-04',
      category: 'Belanja Bulanan',
      items: [{ id: 'c', name: 'Kopi', qty: 1, price: 20000 }],
      total: 20000,
      createdAt: '2026-12-04T15:00:00.000Z',
    },
  ]

  const result = mergeImportedTransactions(existing, incoming)
  assert.equal(result.addedCount, 1)
  assert.equal(result.skippedCount, 1)
  assert.equal(result.merged.length, 2)
})

test('saveReportsToStorage mengembalikan status trimmed-images saat penyimpanan penuh', () => {
  const originalLocalStorage = globalThis.localStorage
  let calls = 0
  globalThis.localStorage = {
    setItem(key, val) {
      calls++
      if (calls === 1 && key === 'strukpintar_reports_v1' && val.includes('data:image')) {
        throw new Error('QuotaExceededError')
      }
    },
    getItem() {
      return null
    },
    removeItem() {},
    clear() {},
    key() {
      return null
    },
    length: 0,
  }

  try {
    const reports = [
      {
        id: 'rep-1',
        name: 'Tes',
        createdAt: '2026-12-04T00:00:00.000Z',
        updatedAt: '2026-12-04T00:00:00.000Z',
        transactions: Array.from({ length: 8 }, (_, idx) => ({
          id: `tx-${idx}`,
          merchant: 'Toko',
          date: '2026-12-04',
          category: 'Lainnya',
          items: [{ id: `it-${idx}`, name: 'Barang', qty: 1, price: 1000 }],
          total: 1000,
          receiptImageDataUrl: 'data:image/jpeg;base64,AAAA',
          createdAt: '2026-12-04T00:00:00.000Z',
        })),
      },
    ]

    const status = saveReportsToStorage(reports, 'rep-1')
    assert.equal(status, 'trimmed-images')
  } finally {
    globalThis.localStorage = originalLocalStorage
  }
})

test('ekspor Excel berformat (ExcelJS) membuat 4 sheet rapi dengan gambar foto struk dan bisa diimpor ulang', async () => {
  const withPhotos = [
    {
      ...sampleTransactions[0],
      receiptImageDataUrl: TINY_PNG_DATA_URL,
      receiptImages: [TINY_PNG_DATA_URL],
    },
    sampleTransactions[1],
    {
      ...sampleTransactions[2],
      receiptImageDataUrl: TINY_PNG_DATA_URL,
    },
  ]

  const { workbook, photoCount } = await buildStyledExcelWorkbook(
    ExcelJS,
    withPhotos,
    'Belanja Desember',
  )

  assert.equal(photoCount, 2)
  assert.deepEqual(
    workbook.worksheets.map((ws) => ws.name),
    [
      'Laporan Pengeluaran',
      'Rincian Per Barang',
      'Ringkasan Kategori',
      'Lampiran Foto Struk',
    ],
  )

  const wsLaporan = workbook.getWorksheet('Laporan Pengeluaran')
  assert.equal(wsLaporan.getCell('H8').formula, 'SUM(H5:H7)')
  assert.equal(wsLaporan.getCell('H5').numFmt, '"Rp "#,##0')
  assert.equal(wsLaporan.getImages().length, 2)
  assert.equal(wsLaporan.getCell('I6').value, '-')
  assert.equal(wsLaporan.getCell('I8').value, '')
  assert.equal(wsLaporan.views[0].state, undefined)
  assert.equal(wsLaporan.getCell('A1').font?.name, 'Times New Roman')
  assert.equal(wsLaporan.getCell('D5').font?.name, 'Times New Roman')

  const wsFoto = workbook.getWorksheet('Lampiran Foto Struk')
  assert.equal(wsFoto.getImages().length, 2)
  assert.ok(wsFoto.getRow(5).height >= 110)

  // Pastikan hasil buffer ExcelJS valid dan tetap bisa diimpor ulang oleh StrukPintar
  const rawBuffer = await workbook.xlsx.writeBuffer()
  const reloaded = XLSX.read(Buffer.from(rawBuffer), { type: 'buffer' })
  const { transactions } = parseTransactionsFromWorkbook(
    XLSX,
    reloaded,
    'StrukPintar_Belanja_Desember_2026-12-07.xlsx',
  )

  assert.equal(transactions.length, 3)
  assert.equal(transactions[0].merchant, 'Indomaret Sudirman')
  assert.equal(transactions[0].total, 55500)
  assert.equal(transactions[1].total, 18000)
  assert.equal(transactions[2].merchant, 'SPBU Pertamina')
  assert.equal(transactions[2].total, 130000)
})
