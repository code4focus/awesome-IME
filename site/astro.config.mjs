import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://code4focus.github.io',
  base: '/awesome-IME',
  output: 'static',
  vite: {
    plugins: [tailwindcss()],
  },
});
