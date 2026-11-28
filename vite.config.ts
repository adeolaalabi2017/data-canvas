import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Set when the site is served from a sub-path, as on GitHub Pages.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
});
