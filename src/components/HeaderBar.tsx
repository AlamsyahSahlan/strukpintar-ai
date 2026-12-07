import { BrandLogo } from './BrandLogo'

interface HeaderBarProps {
  isApilogyConnected: boolean
}

export function HeaderBar({
  isApilogyConnected,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#2F2A26] bg-[#1C1917]">
      <div className="grid h-[3px] w-full grid-cols-4">
        <div className="bg-[#0F4C5C]" />
        <div className="bg-[#059669]" />
        <div className="bg-[#D97706]" />
        <div className="bg-[#C2410C]" />
      </div>
      <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <BrandLogo size={36} className="shrink-0" />
          <div className="flex flex-col">
            <span className="text-[16px] font-bold tracking-tight text-[#FAF8F3] leading-none">
              StrukPintar
            </span>
            <span className="mt-1 hidden text-[11px] text-[#A8A29E] sm:inline">
              Buku Catatan Pengeluaran &amp; Struk
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="hidden items-center gap-2 text-xs sm:flex">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                isApilogyConnected
                  ? 'border-[#2D6A77] bg-[#0F4C5C]/40 text-[#CCFBF1]'
                  : 'border-[#3F3A35] bg-[#292524] text-[#D6D3D1]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isApilogyConnected ? 'bg-[#2DD4BF]' : 'bg-[#A8A29E]'
                }`}
              />
              {isApilogyConnected ? 'Apilogy Terhubung' : 'Mode Lokal'}
            </span>
          </div>
        </div>
      </div>
    </header>
  )
}

