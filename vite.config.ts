import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

type ApiHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

async function loadApiHandler(fileName: string): Promise<ApiHandler> {
  const fileUrl = pathToFileURL(resolve(process.cwd(), 'api', fileName)).href
  const mod = (await import(fileUrl)) as { default: ApiHandler }
  return mod.default
}

function localApiRoutesPlugin(mode: string): Plugin {
  return {
    name: 'local-vercel-api-routes',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), '')
      for (const key of [
        'APILOGY_OCR_KEY',
        'APILOGY_LLM_KEY',
        'WATSONX_BEARER_TOKEN',
        'VITE_APILOGY_OCR_KEY',
        'VITE_APILOGY_LLM_KEY',
        'VITE_WATSONX_BEARER_TOKEN',
      ]) {
        if (env[key] && !process.env[key]) {
          process.env[key] = env[key]
        }
      }

      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0]
        if (pathname === '/api/status') {
          const handler = await loadApiHandler('status.js')
          await handler(req, res)
          return
        }
        if (pathname === '/api/ocr') {
          const handler = await loadApiHandler('ocr.js')
          await handler(req, res)
          return
        }
        if (pathname === '/api/llm') {
          const handler = await loadApiHandler('llm.js')
          await handler(req, res)
          return
        }
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), localApiRoutesPlugin(mode)],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'vendor-charts', test: /node_modules[\\/](recharts|d3-|victory-vendor|@reduxjs|redux|es-toolkit)/ },
            { name: 'vendor-exceljs', test: /node_modules[\\/]exceljs[\\/]/ },
            { name: 'vendor-xlsx', test: /node_modules[\\/]xlsx[\\/]/ },
            { name: 'vendor-ocr', test: /node_modules[\\/]tesseract\.js/ },
          ],
        },
      },
    },
  },
}))
