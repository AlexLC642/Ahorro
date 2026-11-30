import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Genera los iconos PNG para Android/iPhone a partir de public/icon.svg
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: '#262457' } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#262457' } },
  },
  images: ['public/icon.svg'],
})
