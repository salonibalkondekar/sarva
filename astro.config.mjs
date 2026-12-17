import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Sarva is served from salonib.com/sarva, so every URL starts with /sarva.
export default defineConfig({
  site: 'https://salonib.com',
  base: '/sarva',
  trailingSlash: 'always',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // Workers load codecs on demand, so they must be ES modules.
    worker: { format: 'es' },
  },
  server: { port: 4321, host: '127.0.0.1' },
  devToolbar: { enabled: false },
});
