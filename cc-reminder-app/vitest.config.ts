import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
    },
    css: {
      transform: {
        propertyReadwrite: ['value'],
        transform: (content: string, id: string) => {
          if (id.endsWith('.css')) {
            return { code: content.replace(/@import.*;/g, '') }
          }
          return { code: content }
        },
      },
    },
  }),
)
