import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})
after(() => server.close())

const { parseIndonesianReceiptText } = await server.ssrLoadModule(
  '/src/services/apilogyService.ts',
)

test('teks kosong tidak menghasilkan data struk contoh', () => {
  const result = parseIndonesianReceiptText('')
  assert.equal(result.merchant, '')
  assert.equal(result.date, '')
  assert.deepEqual(result.items, [])
  assert.equal(result.total, 0)
})

test('total tanpa rincian tidak membuat barang baru', () => {
  const result = parseIndonesianReceiptText('TOTAL: 12.000')
  assert.deepEqual(result.items, [])
  assert.equal(result.total, 12000)
  assert.equal(result.date, '')
})

test('rincian yang terbaca tetap diproses', () => {
  const result = parseIndonesianReceiptText(
    'TOKO MAJU\n12/11/2026\nSUSU 2 x 10.000 20.000\nTOTAL: 20.000',
  )
  assert.equal(result.merchant, 'Toko Maju')
  assert.equal(result.date, '2026-11-12')
  assert.deepEqual(result.items, [{ name: 'Susu', qty: 2, price: 10000 }])
  assert.equal(result.total, 20000)
})

test('struk SPBU Pertamina terbaca lengkap termasuk tanggal, produk BBM, dan total', () => {
  const result = parseIndonesianReceiptText(
    [
      'PERTAMINA',
      'SPBU 3416936',
      'REST AREA 780A BATANG',
      'Shift: 2 No. Trans: 11348643',
      'Waktu: 30/12/2025 20:33:17',
      'Pulau/Pompa: 6',
      'Nama Produk: BIO SOLAR',
      'Harga/Liter: Rp. 6.800',
      'Volume : (L) 73.529',
      'Total Harga: Rp. 500.000',
      'Operator : tri widodo',
      'CASH',
      'Rp. 500.000',
      'No. Plat : H9183QH',
      'Anda menggunakan subsidi bbm dari negara : Biosolar Rp 4.965/liter dan Pertalite Rp 1.512/liter',
    ].join('\n'),
  )
  assert.equal(result.merchant, 'SPBU Pertamina')
  assert.equal(result.date, '2025-12-30')
  assert.equal(result.category, 'Transportasi/BBM')
  assert.deepEqual(result.items, [{ name: 'Bio Solar (73.529 L)', qty: 1, price: 500000 }])
  assert.equal(result.total, 500000)
})

test('struk SPBU dengan baris label dan nilai terpisah tetap terbaca', () => {
  const result = parseIndonesianReceiptText(
    [
      'PERTAMINA',
      'SPBU 34.16.936',
      'Waktu: 30 / 12 / 2025 20:33',
      'Nama Produk:',
      'PERTALITE',
      'Volume:',
      '(L) 15,00',
      'Total Harga:',
      'Rp. 150.000',
    ].join('\n'),
  )
  assert.equal(result.merchant, 'SPBU Pertamina')
  assert.equal(result.date, '2025-12-30')
  assert.deepEqual(result.items, [{ name: 'Pertalite (15.00 L)', qty: 1, price: 150000 }])
  assert.equal(result.total, 150000)
})
