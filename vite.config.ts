import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('@react-three')) return 'vendor-3d';
          if (id.includes('node_modules/firebase') || id.includes('@firebase')) return 'vendor-firebase';
          if (id.includes('node_modules/recharts') || id.includes('d3-')) return 'vendor-charts';
          if (id.includes('node_modules/framer-motion') || id.includes('gsap')) return 'vendor-motion';
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      },
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      }
    }
  }
})

