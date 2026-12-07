import type {
  ExtractedReceipt,
  SampleReceiptKey,
  Transaction,
} from '../types/receipt'
import {
  getRecentCurrentMonthDate,
  getTodayIsoDate,
  renderReceiptImageDataUrl,
  type VisualReceiptSpec,
} from '../utils/formatters'

export interface SampleReceiptPreset {
  key: SampleReceiptKey
  buttonLabel: string
  badgeText: string
  filename: string
  rawOcrText: string
  extracted: ExtractedReceipt
  visualSpec: VisualReceiptSpec
}

export function getSampleReceipts(): Record<SampleReceiptKey, SampleReceiptPreset> {
  const today = getTodayIsoDate()

  return {
    indomaret: {
      key: 'indomaret',
      buttonLabel: 'Contoh Struk Indomaret',
      badgeText: 'Minimarket',
      filename: 'struk-indomaret-point.png',
      rawOcrText: [
        'PT INDOMARCO PRISMATAMA',
        'INDOMARET POINT SUDIRMAN',
        'JL. JEND SUDIRMAN KAV 21 JAKARTA',
        `TGL: ${today} 09:42  KSR: RINA`,
        'NO : IDM-2026-88412',
        '----------------------------------------',
        'INDOMIE GORENG SPESIAL 85G',
        '  4 x 3.200                   12.800',
        'ULTRA MILK FULL CREAM 1L',
        '  2 x 19.500                  39.000',
        'SARI ROTI TAWAR KUPAS',
        '  1 x 16.500                  16.500',
        'TELUR AYAM NEGERI ISI 10',
        '  1 x 28.500                  28.500',
        'AQUA AIR MINERAL 600ML',
        '  2 x 4.100                    8.200',
        '----------------------------------------',
        'HARGA JUAL :                 105.000',
        'TOTAL      :              Rp 105.000',
        'TUNAI/QRIS :              Rp 105.000',
        'TERIMA KASIH - SELAMAT BELANJA KEMBALI',
      ].join('\n'),
      extracted: {
        merchant: 'Indomaret Point Sudirman',
        date: today,
        category: 'Belanja Bulanan',
        items: [
          { name: 'Indomie Goreng Spesial 85g', qty: 4, price: 3200 },
          { name: 'Ultra Milk Full Cream 1L', qty: 2, price: 19500 },
          { name: 'Sari Roti Tawar Kupas', qty: 1, price: 16500 },
          { name: 'Telur Ayam Negeri Isi 10', qty: 1, price: 28500 },
          { name: 'Aqua Air Mineral 600ml', qty: 2, price: 4100 },
        ],
        total: 105000,
      },
      visualSpec: {
        merchantTitle: 'INDOMARET POINT',
        merchantSubtitle: 'PT INDOMARCO PRISMATAMA',
        addressLine: 'Jl. Jend. Sudirman Kav. 21, Jakarta',
        accentColor: '#2563EB',
        receiptNo: 'IDM-2026-88412',
        cashier: 'RINA',
        date: today,
        time: '09:42',
        items: [
          { name: 'Indomie Goreng Spesial 85g', qty: 4, price: 3200 },
          { name: 'Ultra Milk Full Cream 1L', qty: 2, price: 19500 },
          { name: 'Sari Roti Tawar Kupas', qty: 1, price: 16500 },
          { name: 'Telur Ayam Negeri Isi 10', qty: 1, price: 28500 },
          { name: 'Aqua Air Mineral 600ml', qty: 2, price: 4100 },
        ],
        total: 105000,
        paymentMethod: 'QRIS',
        footerNote: 'TERIMA KASIH - SELAMAT BELANJA',
      },
    },

    alfamart: {
      key: 'alfamart',
      buttonLabel: 'Contoh Struk Alfamart',
      badgeText: 'Kebutuhan Rumah',
      filename: 'struk-alfamart-kebon-jeruk.png',
      rawOcrText: [
        'PT SUMBER ALFARIA TRIJAYA TBK',
        'ALFAMART KEBON JERUK RAYA',
        'JL. RAYA KEBON JERUK NO. 45',
        `TGL: ${today} 16:18  KSR: DIMAS`,
        'BON: ALF-90231-JKT',
        '----------------------------------------',
        'BIMOLI MINYAK GORENG 2L',
        '  1 x 38.900                  38.900',
        'BERAS RAMOS SUPER 5KG',
        '  1 x 74.500                  74.500',
        'SUNLIGHT JERUK NIPIS 755ML',
        '  1 x 15.600                  15.600',
        'PEPSODENT PASTA GIGI 190G',
        '  2 x 13.500                  27.000',
        '----------------------------------------',
        'TOTAL ITEM : 4   QTY : 5',
        'TOTAL BELANJA :           Rp 156.000',
        'DEBIT BCA     :           Rp 156.000',
        'LAYANAN KONSUMEN 1500-959',
      ].join('\n'),
      extracted: {
        merchant: 'Alfamart Kebon Jeruk Raya',
        date: today,
        category: 'Belanja Bulanan',
        items: [
          { name: 'Bimoli Minyak Goreng 2L', qty: 1, price: 38900 },
          { name: 'Beras Ramos Super 5kg', qty: 1, price: 74500 },
          { name: 'Sunlight Jeruk Nipis 755ml', qty: 1, price: 15600 },
          { name: 'Pepsodent Pasta Gigi 190g', qty: 2, price: 13500 },
        ],
        total: 156000,
      },
      visualSpec: {
        merchantTitle: 'ALFAMART',
        merchantSubtitle: 'BELANJA PUAS HARGA PAS',
        addressLine: 'Jl. Raya Kebon Jeruk No. 45, Jakarta',
        accentColor: '#DC2626',
        receiptNo: 'ALF-90231-JKT',
        cashier: 'DIMAS',
        date: today,
        time: '16:18',
        items: [
          { name: 'Bimoli Minyak Goreng 2L', qty: 1, price: 38900 },
          { name: 'Beras Ramos Super 5kg', qty: 1, price: 74500 },
          { name: 'Sunlight Jeruk Nipis 755ml', qty: 1, price: 15600 },
          { name: 'Pepsodent Pasta Gigi 190g', qty: 2, price: 13500 },
        ],
        total: 156000,
        paymentMethod: 'DEBIT BCA',
        footerNote: 'TERIMA KASIH ATAS KUNJUNGAN ANDA',
      },
    },

    kafe: {
      key: 'kafe',
      buttonLabel: 'Contoh Struk Kafe/Warung Makan',
      badgeText: 'Kuliner & Ngopi',
      filename: 'struk-kafe-nusantara.png',
      rawOcrText: [
        'KEDAI KOPI & WARUNG NUSANTARA',
        'JL. TEBET TIMUR DALAM NO. 18',
        `TGL: ${today} 12:35  KASIR: SARI`,
        'MEJA: 07 / DINE-IN',
        '----------------------------------------',
        'NASI AYAM BAKAR MADU',
        '  2 x 28.000                  56.000',
        'ES KOPI SUSU GULA AREN',
        '  2 x 18.000                  36.000',
        'TAHU CRISPY CABE GARAM',
        '  1 x 16.000                  16.000',
        'ES TEH MANIS JUMBO',
        '  1 x 8.000                    8.000',
        '----------------------------------------',
        'TOTAL PEMBAYARAN :        Rp 116.000',
        'BAYAR QRIS       :        Rp 116.000',
        'SELAMAT MENIKMATI HIDANGAN KAMI',
      ].join('\n'),
      extracted: {
        merchant: 'Kedai Kopi & Warung Nusantara',
        date: today,
        category: 'Makanan & Minuman',
        items: [
          { name: 'Nasi Ayam Bakar Madu', qty: 2, price: 28000 },
          { name: 'Es Kopi Susu Gula Aren', qty: 2, price: 18000 },
          { name: 'Tahu Crispy Cabe Garam', qty: 1, price: 16000 },
          { name: 'Es Teh Manis Jumbo', qty: 1, price: 8000 },
        ],
        total: 116000,
      },
      visualSpec: {
        merchantTitle: 'WARUNG & KOPI NUSANTARA',
        merchantSubtitle: 'MASAKAN RUMAHAN & KOPI LOKAL',
        addressLine: 'Jl. Tebet Timur Dalam No. 18, Jakarta',
        accentColor: '#D97706',
        receiptNo: 'KWN-0712',
        cashier: 'SARI',
        date: today,
        time: '12:35',
        items: [
          { name: 'Nasi Ayam Bakar Madu', qty: 2, price: 28000 },
          { name: 'Es Kopi Susu Gula Aren', qty: 2, price: 18000 },
          { name: 'Tahu Crispy Cabe Garam', qty: 1, price: 16000 },
          { name: 'Es Teh Manis Jumbo', qty: 1, price: 8000 },
        ],
        total: 116000,
        paymentMethod: 'QRIS',
        footerNote: 'SELAMAT MENIKMATI - SAMPAI JUMPA',
      },
    },
  }
}

export function buildInitialSeedTransactions(): Transaction[] {
  const date1 = getRecentCurrentMonthDate(0)
  const date2 = getRecentCurrentMonthDate(1)
  const date3 = getRecentCurrentMonthDate(3)
  const date4 = getRecentCurrentMonthDate(5)

  const seedSpecs: Array<{
    id: string
    merchant: string
    date: string
    category: Transaction['category']
    items: Transaction['items']
    total: number
    accentColor: string
    subtitle: string
    address: string
    receiptNo: string
    cashier: string
    paymentMethod: string
    rawOcrText: string
  }> = [
    {
      id: 'seed-indomaret-1',
      merchant: 'Indomaret Point Gatot Subroto',
      date: date1,
      category: 'Belanja Bulanan',
      items: [
        { id: 's1-1', name: 'Susu Ultra Milk Cokelat 1L', qty: 2, price: 19500 },
        { id: 's1-2', name: 'Roti Tawar Sari Roti', qty: 1, price: 16500 },
        { id: 's1-3', name: 'Kopi Kapal Api Special 165g', qty: 1, price: 18500 },
        { id: 's1-4', name: 'Sabun Mandi Lifebuoy Cair 400ml', qty: 1, price: 24500 },
      ],
      total: 98500,
      accentColor: '#2563EB',
      subtitle: 'PT INDOMARCO PRISMATAMA',
      address: 'Jl. Gatot Subroto Kav. 32, Jakarta',
      receiptNo: 'IDM-40129',
      cashier: 'PUTRI',
      paymentMethod: 'QRIS',
      rawOcrText:
        'INDOMARET POINT GATOT SUBROTO\nSUSU ULTRA MILK COKELAT 1L 2 x 19.500 = 39.000\nROTI TAWAR SARI ROTI 1 x 16.500 = 16.500\nKOPI KAPAL API SPECIAL 165G 1 x 18.500 = 18.500\nSABUN MANDI LIFEBUOY CAIR 400ML 1 x 24.500 = 24.500\nTOTAL : Rp 98.500',
    },
    {
      id: 'seed-alfamart-2',
      merchant: 'Alfamart Cempaka Putih',
      date: date2,
      category: 'Belanja Bulanan',
      items: [
        { id: 's2-1', name: 'Beras Setra Ramos 5kg', qty: 1, price: 74500 },
        { id: 's2-2', name: 'Minyak Goreng Tropical 2L', qty: 1, price: 37500 },
        { id: 's2-3', name: 'Gula Pasir Gulaku 1kg', qty: 2, price: 17500 },
        { id: 's2-4', name: 'Deterjen Rinso Anti Noda 770g', qty: 1, price: 23000 },
      ],
      total: 170000,
      accentColor: '#DC2626',
      subtitle: 'PT SUMBER ALFARIA TRIJAYA TBK',
      address: 'Jl. Cempaka Putih Tengah No. 12',
      receiptNo: 'ALF-77821',
      cashier: 'ANDI',
      paymentMethod: 'DEBIT MANDIRI',
      rawOcrText:
        'ALFAMART CEMPAKA PUTIH\nBERAS SETRA RAMOS 5KG 1 x 74.500 = 74.500\nMINYAK GORENG TROPICAL 2L 1 x 37.500 = 37.500\nGULA PASIR GULAKU 1KG 2 x 17.500 = 35.000\nDETERJEN RINSO ANTI NODA 770G 1 x 23.000 = 23.000\nTOTAL : Rp 170.000',
    },
    {
      id: 'seed-warung-3',
      merchant: 'Warung Makan Padang & Kopi Senja',
      date: date3,
      category: 'Makanan & Minuman',
      items: [
        { id: 's3-1', name: 'Nasi Rendang Sapi Komplit', qty: 2, price: 32000 },
        { id: 's3-2', name: 'Ayam Pop Sambal Lado', qty: 1, price: 24000 },
        { id: 's3-3', name: 'Es Kopi Susu Aren', qty: 2, price: 18000 },
        { id: 's3-4', name: 'Kerupuk Kulit Kuah Gulai', qty: 1, price: 11000 },
      ],
      total: 135000,
      accentColor: '#D97706',
      subtitle: 'MASAKAN PADANG ASLI & KOPI',
      address: 'Jl. Kemang Raya No. 8, Jakarta Selatan',
      receiptNo: 'WMP-2091',
      cashier: 'UNI DESI',
      paymentMethod: 'TUNAI',
      rawOcrText:
        'WARUNG MAKAN PADANG & KOPI SENJA\nNASI RENDANG SAPI KOMPLIT 2 x 32.000 = 64.000\nAYAM POP SAMBAL LADO 1 x 24.000 = 24.000\nES KOPI SUSU AREN 2 x 18.000 = 36.000\nKERUPUK KULIT KUAH GULAI 1 x 11.000 = 11.000\nTOTAL : Rp 135.000',
    },
    {
      id: 'seed-pertamina-4',
      merchant: 'SPBU Pertamina Pasti Pas 31.128',
      date: date4,
      category: 'Transportasi/BBM',
      items: [
        { id: 's4-1', name: 'Pertamax RON 92 (15 Liter)', qty: 15, price: 13000 },
      ],
      total: 195000,
      accentColor: '#0284C7',
      subtitle: 'PERTAMINA PASTI PAS',
      address: 'SPBU 31.128.02 MT Haryono, Jakarta',
      receiptNo: 'SPBU-551902',
      cashier: 'POMPA 04',
      paymentMethod: 'MYPERTAMINA QRIS',
      rawOcrText:
        'SPBU PERTAMINA PASTI PAS 31.128\nPRODUK : PERTAMAX\nVOLUME : 15,00 LITER\nHARGA/L: Rp 13.000\nTOTAL  : Rp 195.000',
    },
  ]

  return seedSpecs.map((spec, idx) => ({
    id: spec.id,
    merchant: spec.merchant,
    date: spec.date,
    category: spec.category,
    items: spec.items,
    total: spec.total,
    rawOcrText: spec.rawOcrText,
    receiptImageDataUrl: renderReceiptImageDataUrl({
      merchantTitle: spec.merchant.toUpperCase().slice(0, 24),
      merchantSubtitle: spec.subtitle,
      addressLine: spec.address,
      accentColor: spec.accentColor,
      receiptNo: spec.receiptNo,
      cashier: spec.cashier,
      date: spec.date,
      time: `1${idx}:25`,
      items: spec.items,
      total: spec.total,
      paymentMethod: spec.paymentMethod,
      footerNote: 'STRUK TERSIMPAN OTOMATIS DI STRUKPINTAR AI',
    }),
    sourceMode: 'smart-fallback',
    isSample: true,
    createdAt: new Date(Date.now() - idx * 86_400_000).toISOString(),
  }))
}
