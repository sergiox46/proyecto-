import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // rutas relativas: funciona en cualquier carpeta o subdominio
  plugins: [react()],
  server: { host: true },
});
