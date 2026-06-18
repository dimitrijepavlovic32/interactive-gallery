// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: process.env.NODE_ENV !== 'production' },

  app: {
    head: {
      title: 'Interactive Gallery',
      meta: [
        {
          name: 'description',
          content: 'Walk-through 3D shader gallery built with Nuxt, Vue, and Three.js.'
        }
      ],
      link: [{ rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' }]
    }
  },

  // Build optimizations
  vite: {
    build: {
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true, // Remove console.log in production
          drop_debugger: true
        }
      },
      rollupOptions: {
        output: {
          manualChunks: {
            'three': ['three'],
            'vue': ['vue', 'vue-router']
          }
        }
      }
    },
    optimizeDeps: {
      include: ['three']
    }
  },
  
  // Performance optimizations
  experimental: {
    payloadExtraction: false // Faster builds
  }
})
