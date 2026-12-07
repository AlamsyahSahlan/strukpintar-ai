const BIGVISION_OCR_PRIMARY_URL =
  'https://bigvision.api.apilogy.id/bigvision-ocr-prod/1.0.0/analytics/ocr/image-to-text'
const BIGVISION_OCR_ALT_URL =
  'https://bigvision.api.apilogy.id/bigvision-ocr-prod/1.0.0/analytics/ocr/free-form-ocr-extract'

const MAX_BODY_BYTES = 4_500_000

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > MAX_BODY_BYTES) {
      throw new Error('Ukuran foto terlalu besar untuk diproses server.')
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? JSON.parse(raw) : {}
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

function extractTextFromPayload(payload) {
  if (!payload) return ''
  if (typeof payload === 'string') return payload.trim()
  if (typeof payload !== 'object') return ''

  const directKeys = ['text', 'full_text', 'raw_text', 'result', 'ocr_text', 'content']
  for (const key of directKeys) {
    const val = payload[key]
    if (typeof val === 'string' && val.trim()) {
      return val.trim()
    }
  }

  if (payload.data) {
    const nested = extractTextFromPayload(payload.data)
    if (nested) return nested
  }

  if (Array.isArray(payload.results)) {
    const lines = payload.results
      .map((entry) => extractTextFromPayload(entry))
      .filter(Boolean)
    if (lines.length > 0) return lines.join('\n')
  }

  if (Array.isArray(payload.lines)) {
    const lines = payload.lines
      .map((line) => (typeof line === 'string' ? line : extractTextFromPayload(line)))
      .filter(Boolean)
    if (lines.length > 0) return lines.join('\n')
  }

  return ''
}

async function fetchWithTimeout(url, init, timeoutMs = 18000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function callBigVisionEndpoint(endpointUrl, buffer, fileName, mimeType, apiKey) {
  const formData = new FormData()
  const blob = new Blob([buffer], { type: mimeType })
  formData.append('image', blob, fileName)

  try {
    const response = await fetchWithTimeout(endpointUrl, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        Accept: 'application/json',
      },
      body: formData,
    })

    if (!response.ok) return { text: '', status: response.status }
    const json = await response.json()
    const text = extractTextFromPayload(json)
    if (text && text.toLowerCase() !== 'forged') {
      return { text, status: response.status }
    }
    return { text: '', status: response.status }
  } catch {
    return { text: '', status: 0 }
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' })
    return
  }

  const userKeyHeader = req.headers['x-user-api-key']
  const userKey = Array.isArray(userKeyHeader) ? userKeyHeader[0] : userKeyHeader
  const apiKey = (
    userKey ||
    process.env.APILOGY_OCR_KEY ||
    process.env.VITE_APILOGY_OCR_KEY ||
    ''
  ).trim()

  if (!apiKey) {
    sendJson(res, 200, { ok: false, reason: 'missing-key' })
    return
  }

  let body
  try {
    body = await readJsonBody(req)
  } catch (err) {
    sendJson(res, 400, {
      ok: false,
      error: err instanceof Error ? err.message : 'Data permintaan tidak valid.',
    })
    return
  }

  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : ''
  const fileName =
    typeof body.fileName === 'string' && body.fileName.trim()
      ? body.fileName.trim()
      : 'struk.jpg'
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
      ? body.mimeType
      : 'image/jpeg'

  if (!imageBase64) {
    sendJson(res, 400, { ok: false, error: 'Foto struk tidak ditemukan.' })
    return
  }

  const buffer = Buffer.from(imageBase64, 'base64')

  const primary = await callBigVisionEndpoint(
    BIGVISION_OCR_PRIMARY_URL,
    buffer,
    fileName,
    mimeType,
    apiKey,
  )
  if (primary.text) {
    sendJson(res, 200, {
      ok: true,
      text: primary.text,
      providerLabel: 'BigVision OCR (Apilogy)',
    })
    return
  }

  const alt = await callBigVisionEndpoint(
    BIGVISION_OCR_ALT_URL,
    buffer,
    fileName,
    mimeType,
    apiKey,
  )
  if (alt.text) {
    sendJson(res, 200, {
      ok: true,
      text: alt.text,
      providerLabel: 'BigVision Free-Form OCR (Apilogy)',
    })
    return
  }

  sendJson(res, 200, {
    ok: false,
    reason: 'upstream-failed',
    upstreamStatus: primary.status || alt.status,
  })
}
