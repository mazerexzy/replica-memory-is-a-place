import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /[\\/]node_modules[\\/]three[\\/]/ },
            { name: 'motion-libs', test: /[\\/]node_modules[\\/](gsap|lenis)[\\/]/ },
          ],
        },
      },
    },
  },
});
