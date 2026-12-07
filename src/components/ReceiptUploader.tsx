import {
  Camera,
  ImagePlus,
  Plus,
  RotateCcw,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import type { SampleReceiptKey, ScannedReceiptAttachment } from '../types/receipt'
import { formatRupiah } from '../utils/formatters'

interface ReceiptUploaderProps {
  previewUrl: string | null
  previewFileName: string
  scannedNotas: ScannedReceiptAttachment[]
  activeNotaIndex: number
  isScanning: boolean
  scanStageMessage: string
  activeSampleKey: SampleReceiptKey | null
  onSelectFiles: (files: File[], mode: 'replace' | 'append') => void
  onSelectSample: (key: SampleReceiptKey, mode: 'replace' | 'append') => void
  onSelectNotaIndex: (index: number) => void
  onClearPreview: () => void
}

export function ReceiptUploader({
  previewUrl,
  previewFileName,
  scannedNotas,
  activeNotaIndex,
  isScanning,
  scanStageMessage,
  activeSampleKey,
  onSelectFiles,
  onSelectSample,
  onSelectNotaIndex,
  onClearPreview,
}: ReceiptUploaderProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>(
    'environment',
  )
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false)
  const [pendingUploadMode, setPendingUploadMode] = useState<'replace' | 'append'>(
    'replace',
  )

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const cameraRearInputRef = useRef<HTMLInputElement | null>(null)
  const cameraFrontInputRef = useRef<HTMLInputElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)

  const triggerFilePicker = (mode: 'replace' | 'append') => {
    setPendingUploadMode(mode)
    fileInputRef.current?.click()
  }

  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop())
        mediaStreamRef.current = null
      }
    }
  }, [])

  const validateAndProcessFiles = (
    fileList: FileList | File[] | undefined,
    mode: 'replace' | 'append',
  ) => {
    if (!fileList || fileList.length === 0) return
    setUploadError(null)
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    const validFiles: File[] = []

    for (const file of Array.from(fileList)) {
      const validExt = /\.(jpe?g|png|webp)$/i.test(file.name)
      if (validTypes.includes(file.type) || validExt) {
        validFiles.push(file)
      }
    }

    if (validFiles.length === 0) {
      setUploadError('Gunakan file gambar berformat JPG, PNG, atau WEBP.')
      return
    }
    onSelectFiles(validFiles, mode)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    if (isScanning) return
    const mode: 'replace' | 'append' = previewUrl ? 'append' : 'replace'
    validateAndProcessFiles(e.dataTransfer.files, mode)
  }

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      stopWebcam()
      validateAndProcessFiles(files, pendingUploadMode)
    }
    e.target.value = ''
  }

  const stopStreamTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }
  }

  const startCameraStream = async (mode: 'environment' | 'user') => {
    setCameraError(null)
    setIsSwitchingCamera(true)
    stopStreamTracks()

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraFacingMode(mode)
      setIsSwitchingCamera(false)
      setCameraError(
        'Kamera langsung memerlukan izin browser. Gunakan tombol Kamera Belakang / Kamera Depan di bawah.',
      )
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      })
      mediaStreamRef.current = stream
      setCameraFacingMode(mode)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
    } catch {
      setCameraError(
        'Akses kamera langsung dibatasi oleh browser. Anda tetap bisa membuka kamera HP (Depan / Belakang) lewat tombol di bawah.',
      )
    } finally {
      setIsSwitchingCamera(false)
    }
  }

  const openWebcamCapture = async (mode: 'replace' | 'append' = 'replace') => {
    setPendingUploadMode(mode)
    setIsCameraModalOpen(true)
    await startCameraStream('environment')
  }

  const handleToggleCameraFacing = async () => {
    const nextMode = cameraFacingMode === 'environment' ? 'user' : 'environment'
    await startCameraStream(nextMode)
  }

  const stopWebcam = () => {
    stopStreamTracks()
    setIsCameraModalOpen(false)
  }

  const capturePhotoFromWebcam = () => {
    const video = videoRef.current
    if (!video) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth || 1280
    canvas.height = video.videoHeight || 960
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    // Gambar tetap normal (tidak terbalik cermin) supaya teks struk terbaca jelas oleh OCR
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const capturedFile = new File(
            [blob],
            `struk-kamera-${Date.now()}.jpg`,
            { type: 'image/jpeg' },
          )
          const modeToUse = pendingUploadMode
          stopWebcam()
          onSelectFiles([capturedFile], modeToUse)
        }
      },
      'image/jpeg',
      0.92,
    )
  }

  const sampleButtons: Array<{ key: SampleReceiptKey; label: string }> = [
    { key: 'indomaret', label: 'Struk Indomaret' },
    { key: 'alfamart', label: 'Struk Alfamart' },
    { key: 'kafe', label: 'Struk Warung / Kafe' },
  ]

  return (
    <div className="flex h-full flex-col bg-[#F5F2EB]">
      <div className="border-b border-[#C5DCE2] bg-[#E6F1F4] px-5 py-3.5 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#0F4C5C] text-[11px] font-bold text-white">
            1
          </span>
          <h2 className="text-sm font-bold text-[#1C1917]">Foto Struk Belanja</h2>
        </div>
        <p className="mt-0.5 text-xs text-[#3D5C66]">
          Unggah 1 atau beberapa foto nota sekaligus — total otomatis dijumlahkan.
        </p>
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={cameraRearInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={cameraFrontInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleFileChange}
        className="hidden"
      />

      {!previewUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            if (!isScanning) setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => { if (!isScanning) triggerFilePicker('replace') }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (!isScanning && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault()
              triggerFilePicker('replace')
            }
          }}
          className={`flex flex-1 min-h-[230px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
            isDragging
              ? 'border-[#0F4C5C] bg-[#E6F1F4]/60'
              : 'border-[#C5BEB0] bg-[#FFFFFF] hover:border-[#0F4C5C]'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#D6D0C4] bg-[#F5F2EB] text-[#0F4C5C]">
            <Upload className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#1C1917]">
            Tarik foto struk ke sini, atau pilih dari perangkat
          </p>
          <p className="mt-1 text-xs text-[#78716C]">
            JPG, PNG, WEBP (bisa pilih lebih dari 1 foto nota)
          </p>

          <div
            className="mt-4 flex flex-wrap items-center justify-center gap-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={isScanning}
              onClick={() => triggerFilePicker('replace')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F4C5C] px-4 text-xs font-semibold text-white transition hover:bg-[#0B3B48]"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Pilih Foto Nota
            </button>
            <button
              type="button"
              disabled={isScanning}
              onClick={() => openWebcamCapture('replace')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#C9C2B5] bg-[#FAF8F3] px-4 text-xs font-semibold text-[#292524] transition hover:border-[#0F4C5C] hover:bg-[#EFECE3]"
            >
              <Camera className="h-3.5 w-3.5 text-[#0F4C5C]" />
              Buka Kamera
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2.5">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              if (!isScanning) setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className="flex flex-1 flex-col overflow-hidden rounded-xl border border-[#2F2A26] bg-[#1C1917]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#2F2A26] px-3.5 py-2.5 text-xs text-[#D6D3D1]">
              <span className="truncate font-medium">
                {scannedNotas.length > 1
                  ? `Nota ${activeNotaIndex + 1} dari ${scannedNotas.length} (${previewFileName})`
                  : previewFileName || 'Foto Struk'}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={onClearPreview}
                  title="Mulai ulang dari kosong"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#292524] px-2.5 py-1 text-[11px] text-[#E7E5E4] hover:bg-[#3F3A35] disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
            </div>

            <div className="relative flex max-h-[290px] min-h-[210px] flex-1 items-center justify-center overflow-hidden bg-[#141210] p-3">
              <img
                src={previewUrl}
                alt="Pratinjau foto struk belanja"
                className="max-h-[268px] w-auto rounded object-contain"
              />

              {isScanning && (
                <>
                  <div className="laser-scanner-glow" />
                  <div className="laser-scanner-beam" />
                  <div className="absolute bottom-3 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-[#2DD4BF]/40 bg-[#1C1917]/95 px-3.5 py-1 text-[11px] font-medium text-[#CCFBF1] whitespace-nowrap shadow-lg">
                    {scanStageMessage || 'Sedang membaca struk...'}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Daftar Tab Nota jika sudah menggabungkan lebih dari 1 nota */}
          {scannedNotas.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {scannedNotas.map((nota, idx) => (
                <button
                  key={nota.id}
                  type="button"
                  onClick={() => onSelectNotaIndex(idx)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    idx === activeNotaIndex
                      ? 'border-[#0F4C5C] bg-[#E6F1F4] text-[#0F4C5C]'
                      : 'border-[#D6D0C4] bg-white text-[#57534E] hover:bg-[#FAF8F3]'
                  }`}
                >
                  <span>Nota {idx + 1}:</span>
                  <span className="font-semibold tabular-nums">
                    {formatRupiah(nota.total)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Tombol Utama Tambah Nota Lagi */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => triggerFilePicker('append')}
              className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#0F4C5C] px-3 text-xs font-semibold text-white transition hover:bg-[#0B3B48] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Nota Baru (Gabung Total)
            </button>
            <button
              type="button"
              disabled={isScanning}
              onClick={() => openWebcamCapture('append')}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#C9C2B5] bg-white px-3 text-xs font-semibold text-[#292524] transition hover:border-[#0F4C5C] hover:bg-[#FAF8F3] disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5 text-[#0F4C5C]" />
              Foto Nota Baru
            </button>
          </div>
        </div>
      )}

      {isScanning && !previewUrl && (
        <p role="status" className="mt-2 text-xs text-[#0F4C5C]">
          {scanStageMessage || 'Sedang membaca struk...'}
        </p>
      )}
      {uploadError && (
        <p className="mt-2 text-xs font-medium text-rose-700">{uploadError}</p>
      )}

      {!previewUrl && (
        <div className="mt-4 border-t border-[#DED8CC] pt-3.5">
          <p className="mb-2 text-xs font-medium text-[#57534E]">
            Atau uji coba cepat dengan contoh struk:
          </p>
          <div className="flex flex-wrap gap-2">
            {sampleButtons.map((btn) => (
              <button
                key={btn.key}
                type="button"
                disabled={isScanning}
                onClick={() => onSelectSample(btn.key, 'replace')}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                  activeSampleKey === btn.key && scannedNotas.length <= 1
                    ? 'border-[#0F4C5C] bg-[#E6F1F4] text-[#0F4C5C]'
                    : 'border-[#CFC8BC] bg-white text-[#292524] hover:border-[#0F4C5C] hover:bg-[#FAF8F3]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {isCameraModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-xl border border-[#CFC8BC] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5E0D6] bg-[#F5F2EB] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-[#1C1917]">Ambil Foto Struk</h3>
                <p className="text-[11px] text-[#57534E]">
                  Mode aktif:{' '}
                  {cameraFacingMode === 'environment'
                    ? 'Kamera Belakang'
                    : 'Kamera Depan'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {!cameraError && (
                  <button
                    type="button"
                    disabled={isSwitchingCamera}
                    onClick={handleToggleCameraFacing}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D6D0C4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#292524] hover:bg-[#F5F2EB] disabled:opacity-50"
                  >
                    <SwitchCamera className="h-3.5 w-3.5 text-[#0F4C5C]" />
                    <span>
                      {cameraFacingMode === 'environment'
                        ? 'Ke Kamera Depan'
                        : 'Ke Kamera Belakang'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={stopWebcam}
                  className="cursor-pointer rounded-lg p-1.5 text-[#78716C] hover:bg-[#E7E3DA] hover:text-[#1C1917]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-5">
              {cameraError ? (
                <div className="space-y-3 rounded-lg border border-[#D6D0C4] bg-[#FAF8F3] p-4 text-xs text-[#44403C]">
                  <p>{cameraError}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => cameraRearInputRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F4C5C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3B48]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Kamera Belakang HP
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraFrontInputRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#C9C2B5] bg-white px-3.5 py-2 text-xs font-medium text-[#292524] hover:bg-[#F5F2EB]"
                    >
                      <SwitchCamera className="h-3.5 w-3.5" />
                      Kamera Depan HP
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopWebcam()
                        fileInputRef.current?.click()
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D6D0C4] bg-white px-3.5 py-2 text-xs font-medium text-[#57534E] hover:bg-[#F5F2EB]"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Pilih Galeri
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative overflow-hidden rounded-lg bg-[#141210]">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`max-h-[340px] min-h-[220px] w-full object-cover ${
                        cameraFacingMode === 'user' ? '-scale-x-100' : ''
                      }`}
                    />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-[#57534E]">
                      <button
                        type="button"
                        onClick={() => cameraRearInputRef.current?.click()}
                        className="cursor-pointer underline hover:text-[#1C1917]"
                      >
                        Kamera Bawaan HP (Belakang)
                      </button>
                      <span>&bull;</span>
                      <button
                        type="button"
                        onClick={() => cameraFrontInputRef.current?.click()}
                        className="cursor-pointer underline hover:text-[#1C1917]"
                      >
                        (Depan)
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={stopWebcam}
                        className="cursor-pointer rounded-lg border border-[#D6D0C4] px-3.5 py-2 text-xs font-medium text-[#57534E] hover:bg-[#F5F2EB]"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={capturePhotoFromWebcam}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0F4C5C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3B48]"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Ambil Foto
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  )
}

