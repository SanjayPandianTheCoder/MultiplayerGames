import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const DEFAULT_API_TARGET = 'http://127.0.0.1:5080'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const target = env.VITE_DEV_API_TARGET || DEFAULT_API_TARGET
  return {
    plugins: [react()],
    server: {
      proxy: {
        // secure: false lets the proxy reach the ASP.NET development certificate (https://localhost:57861).
        '/api': { target, secure: false },
        '/hub': { target, ws: true, secure: false },
      },
    },
  }
})
