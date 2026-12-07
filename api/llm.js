const TELKOM_LLM_CHAT_URL =
  'https://telkom-ai-dag.api.apilogy.id/Telkom-LLM/0.0.4/llm/chat/completions'
const WATSONX_LLM_CHAT_URL =
  'https://bigvision.api.apilogy.id/watson-llm-inference/1.0.0/ml/v1/text/chat'
const WATSONX_LLM_GENERATION_URL =
  'https://bigvision.api.apilogy.id/watson-llm-inference/1.0.0/ml/v1/text/generation'

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > 500_000) {
      throw new Error('Ukuran teks terlalu besar.')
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

function extractTextFromLlmPayload(payload) {
  if (!payload || typeof payload !== 'object') return ''

  if (Array.isArray(payload.choices) && payload.choices.length > 0) {
    const first = payload.choices[0]
    if (first && typeof first === 'object') {
      if (first.message && typeof first.message.content === 'string') {
        return first.message.content
      }
      if (typeof first.text === 'string') return first.text
    }
  }

  if (Array.isArray(payload.results) && payload.results.length > 0) {
    const first = payload.results[0]
    if (first && typeof first.generated_text === 'string') {
      return first.generated_text
    }
  }

  if (typeof payload.generated_text === 'string') return payload.generated_text
  if (typeof payload.output === 'string') return payload.output
  if (payload.data) return extractTextFromLlmPayload(payload.data)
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

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' })
    return
  }

  const userKeyHeader = req.headers['x-user-api-key']
  const userKey = Array.isArray(userKeyHeader) ? userKeyHeader[0] : userKeyHeader
  const apiKey = (
    userKey ||
    process.env.APILOGY_LLM_KEY ||
    process.env.VITE_APILOGY_LLM_KEY ||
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

  const rawOcrText = typeof body.rawOcrText === 'string' ? body.rawOcrText : ''
  const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : ''

  if (!rawOcrText.trim()) {
    sendJson(res, 400, { ok: false, error: 'Teks struk kosong.' })
    return
  }

  // 1. Telkom LLM (Utama)
  try {
    const telkomRes = await fetchWithTimeout(TELKOM_LLM_CHAT_URL, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model: 'telkom-ai',
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Ekstrak teks struk belanja berikut ke JSON murni:\n\n${rawOcrText}`,
          },
        ],
        temperature: 0.1,
        max_tokens: 900,
        stream: false,
      }),
    })

    if (telkomRes.ok) {
      const data = await telkomRes.json()
      const content = extractTextFromLlmPayload(data)
      if (content) {
        sendJson(res, 200, {
          ok: true,
          content,
          providerLabel: 'Telkom LLM (Apilogy)',
        })
        return
      }
    }
  } catch {
    // Lanjut ke WatsonX
  }

  // 2. WatsonX Chat
  let watsonNeedsBearer = false
  const bearerToken = (
    process.env.WATSONX_BEARER_TOKEN ||
    process.env.VITE_WATSONX_BEARER_TOKEN ||
    ''
  ).trim()

  const watsonHeaders = {
    'x-api-key': apiKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  if (bearerToken) {
    watsonHeaders.Authorization = `Bearer ${bearerToken}`
  }

  try {
    const chatRes = await fetchWithTimeout(
      WATSONX_LLM_CHAT_URL,
      {
        method: 'POST',
        headers: watsonHeaders,
        body: JSON.stringify({
          model_id: 'meta-llama/llama-3-3-70b-instruct',
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `Ekstrak teks struk belanja berikut ke JSON murni:\n\n${rawOcrText}`,
            },
          ],
          parameters: {
            temperature: 0.1,
            max_tokens: 900,
          },
        }),
      },
      15000,
    )

    if (chatRes.status === 401) {
      watsonNeedsBearer = true
    } else if (chatRes.ok) {
      const data = await chatRes.json()
      const content = extractTextFromLlmPayload(data)
      if (content) {
        sendJson(res, 200, {
          ok: true,
          content,
          providerLabel: 'WatsonX LLM (Apilogy)',
        })
        return
      }
    }
  } catch {
    // Lanjut ke WatsonX Generation
  }

  // 3. WatsonX Generation
  if (!watsonNeedsBearer) {
    try {
      const genRes = await fetchWithTimeout(
        WATSONX_LLM_GENERATION_URL,
        {
          method: 'POST',
          headers: watsonHeaders,
          body: JSON.stringify({
            model_id: 'ibm/granite-13b-instruct-v2',
            input: `${systemPrompt}\n\nTeks Struk:\n${rawOcrText}\n\nJSON:`,
            parameters: {
              decoding_method: 'greedy',
              max_new_tokens: 700,
            },
          }),
        },
        15000,
      )

      if (genRes.status === 401) {
        watsonNeedsBearer = true
      } else if (genRes.ok) {
        const data = await genRes.json()
        const content = extractTextFromLlmPayload(data)
        if (content) {
          sendJson(res, 200, {
            ok: true,
            content,
            providerLabel: 'WatsonX LLM (Apilogy)',
          })
          return
        }
      }
    } catch {
      // Fallback di sisi klien
    }
  }

  sendJson(res, 200, { ok: false, watsonNeedsBearer, reason: 'upstream-failed' })
}
