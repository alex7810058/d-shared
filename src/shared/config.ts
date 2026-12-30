export const config = {
    appName: 'ДИЭС (DIAES)',
    get devLogin() {
        return import.meta.env.DEV && import.meta.env.MODE === 'development'
            ? {login: 'Root', password: 'root'}
            : undefined
    },
    apiWorkbench: {
        host: '127.0.0.1',
        port: 47321,
        maxBodyBytes: 2 * 1024 * 1024,
        httpTimeoutMs: 150000,
    },
    dataImport: {
        // Сервер ждёт runtime Hub до 120 секунд; клиент оставляет запас для доставки ответа.
        acquisitionTimeoutMs: 130000,
        // Операторский путь API ждёт Hub до 180 секунд.
        operatorTimeoutMs: 190000,
        // API ограничивает приём выбранных заданий СТД-3300 девятью минутами и 45 секундами.
        std3300DeviceReceptionTimeoutMs: 600_000,
    },
    nats: {
        get webAuth() {
            if (import.meta.env?.MODE !== 'web') return undefined
            return {
                user: import.meta.env.NATS_PUBLIC_USER,
                pass: import.meta.env.NATS_PUBLIC_PASSWORD,
            }
        },
        get debug() {
            return !import.meta.env?.PROD && import.meta.env?.NATS_PUBLIC_DEBUG === 'true'
        },
        get servers() {
            const value = import.meta.env?.NATS_PUBLIC_NATS_URL
            if (!value) throw new Error('Задайте NATS_PUBLIC_NATS_URL в окружении Vite')
            const url = new URL(value)
            if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password) {
                throw new Error(
                    'NATS_PUBLIC_NATS_URL должен содержать ws:// или wss:// URL без доступов',
                )
            }
            return url.href
        },
        timeoutMs: 5000,
    },
    diezApi: {
        subjectPrefix: 'sadko.web',
        application: 'DIAES',
        registrationTimeoutMs: 10000,
        requestTimeoutMs: 60000,
        prognosisTimeoutMs: 70000,
        diagnosisProgressTimeoutMs: 5000,
        diagnosisCancelTimeoutMs: 20000,
        // API ждёт план Hub до 90 с. Оставляем время на транзакцию и ответ последней проверки.
        diagnosisVibrationTimeoutMs: 150_000,
        diagnosisTimeoutMs: 510000,
        // API ждёт расчёт F₀ от Runtime Hub до 90 секунд.
        spinFrequencyTimeoutMs: 120000,
        protocolTimeoutMs: 120000,
        heartbeatIntervalMs: 10000,
    },
} as const
