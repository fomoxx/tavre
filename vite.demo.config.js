import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { copyFile } from 'node:fs/promises';

export default defineConfig({
  base: './',
  define: {
    'import.meta.env.VITE_STATIC_DEMO': JSON.stringify('1'),
  },
  plugins: [
    vue(),
    {
      name: 'demo-index',
      async writeBundle() {
        await copyFile('dist-demo/newtab.html', 'dist-demo/index.html');
      },
    },
  ],
  build: { outDir: 'dist-demo', emptyOutDir: true, rollupOptions: { input: 'newtab.html' } },
});
