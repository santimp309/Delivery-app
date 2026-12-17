import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

const API_SUFFIX = /\/api\/?$/
const DEFAULT_BACKEND_URL = 'http://localhost:3000'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backendOrigin = (env.VITE_API_URL || DEFAULT_BACKEND_URL).replace(API_SUFFIX, '')

  return {
    plugins: [vue()],
    server: {
      proxy: {
        '^/health$': { target: backendOrigin, changeOrigin: true },
        '/api': {
          target: backendOrigin,
          changeOrigin: true
        }
      }
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./tests/setup.js']
    }
  }
})
