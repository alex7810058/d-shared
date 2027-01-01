import {fileURLToPath} from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import {defineConfig, loadEnv} from 'vite'

export default defineConfig(({mode}) => {
    if (mode === 'web') {
        const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'NATS_PUBLIC_')
        let url: URL
        try {
            url = new URL(env.NATS_PUBLIC_NATS_URL ?? '')
        } catch {
            throw new Error('Задайте корректный NATS_PUBLIC_NATS_URL для web-сборки')
        }
        if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password) {
            throw new Error(
                'NATS_PUBLIC_NATS_URL должен содержать ws:// или wss:// URL без доступов',
            )
        }
        if (!env.NATS_PUBLIC_USER || !env.NATS_PUBLIC_PASSWORD) {
            throw new Error('Для web-сборки задайте NATS_PUBLIC_USER и NATS_PUBLIC_PASSWORD')
        }
    }

    return {
        base: './',
        build: {outDir: mode === 'web' ? 'dist-web' : 'dist'},
        envPrefix: ['VITE_', 'NATS_PUBLIC_'],
        plugins: [
            react(),
            tailwindcss(),
            {
                name: 'dev-csp',
                apply: 'serve',
                transformIndexHtml: (html) =>
                    html.replace("script-src 'self';", "script-src 'self' 'unsafe-inline';"),
            },
        ],
        css: {postcss: {plugins: []}},
        resolve: {alias: {'@': fileURLToPath(new URL('./src', import.meta.url))}},
        server: {strictPort: true},
        preview: {strictPort: true},
    }
})
