export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  const hasOcrKey = Boolean(
    (process.env.APILOGY_OCR_KEY || process.env.VITE_APILOGY_OCR_KEY || '').trim(),
  )
  const hasLlmKey = Boolean(
    (process.env.APILOGY_LLM_KEY || process.env.VITE_APILOGY_LLM_KEY || '').trim(),
  )

  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify({ hasOcrKey, hasLlmKey }))
}
