import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        // The API runs separately; in dev the browser talks to it through this proxy (same origin, no CORS).
        proxy: { '/api': 'http://localhost:4000' },
    },
});
