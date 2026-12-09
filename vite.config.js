import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { quasar, transformAssetUrls } from '@quasar/vite-plugin'
// https://vite.dev/config/
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3001'
    }
  },
  plugins: [
    vue({
      template: {
        transformAssetUrls
      }
    }),

    quasar()
  ]
})
