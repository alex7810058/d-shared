import {config} from '@/shared/config'

import {apiIfaces} from '../api-ifaces'
import {apiMethods} from '../api-methods'
import {getNatsRequestOrigin} from '../nats/debug'
import {natsClient, RequestContextChangedError, type createNatsClient} from '../nats/nats-client'
import type {ApiRequest, DiezApiOptions} from './model/types'
import {registerApiConnection} from './registration'
import {ApiResponseError, parseApiResponse} from './utils/utils'

const sessionRejections = new Set([
    'Неверный или просроченный токен',
    'Токен не привязан к текущему клиенту',
])

/** Создаёт прикладной клиент с регистрацией в API и токеном пользовательской сессии в памяти. */
export function createDiezApi(
    transport: ReturnType<typeof createNatsClient>,
    options: DiezApiOptions,
) {
    let session: ReturnType<typeof registerApiConnection> | undefined
    let connection: Awaited<ReturnType<typeof transport.getConnection>> | undefined
    let token: string | undefined
    let recoverSession: (() => Promise<boolean>) | undefined

    async function ensureSession() {
        const nc = await transport.getConnection()
        if (!session || connection !== nc) {
            session?.close()
            connection = nc
            session = registerApiConnection(nc, options)
        }
        const current = session
        try {
            await current.ready
            return current
        } catch (error) {
            current.close()
            if (session === current) session = undefined
            throw error
        }
    }

    return {
        /** Подключает транспорт и дожидается регистрации приложения без отправки команды API. */
        async connect(): Promise<void> {
            await ensureSession()
        },
        async request<T>(
            request: ApiRequest,
            parse: (data: unknown, response?: unknown) => T,
            requestOptions?: {timeoutMs?: number; isCurrent?: () => boolean},
        ): Promise<T> {
            const origin = getNatsRequestOrigin()
            const timeoutMs = requestOptions?.timeoutMs ?? options.requestTimeoutMs
            if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0)
                throw new Error('Некорректное время ожидания ответа API')
            const current = await ensureSession()
            const authorizationRequest =
                request.iface === apiIfaces.user &&
                (request.method === apiMethods.login ||
                    request.method === apiMethods.loginWithToken)
            const requestToken = authorizationRequest ? undefined : token
            const recover = recoverSession
            const send = (subject: string, credential?: string) =>
                transport.request({
                    subject,
                    origin,
                    payload: {...request, ...(credential ? {token: credential} : {})},
                    timeoutMs,
                    isCurrent: requestOptions?.isCurrent,
                    parse: (response) => parse(parseApiResponse(response), response),
                })
            try {
                return await send(current.subject, requestToken)
            } catch (error) {
                // Эти отказы API возвращает до вызова запрошенного метода.
                if (
                    !requestToken ||
                    !recover ||
                    !(error instanceof ApiResponseError) ||
                    !sessionRejections.has(error.message)
                )
                    throw error
                if (requestOptions?.isCurrent?.() === false) throw new RequestContextChangedError()
                if (recover !== recoverSession) throw error
                if (requestToken === token && !(await recover())) throw error
                const registered = await ensureSession()
                if (recover !== recoverSession || !token) throw error
                return send(registered.subject, token)
            }
        },
        setToken(value: string | undefined, recover?: () => Promise<boolean>) {
            token = value
            recoverSession = recover
        },
        close() {
            session?.close()
            session = undefined
            connection = undefined
            token = undefined
            recoverSession = undefined
        },
    }
}

export const diezApi = createDiezApi(natsClient, config.diezApi)
