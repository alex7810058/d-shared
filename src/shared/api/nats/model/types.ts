import type {ConnectionOptions} from '@nats-io/nats-core'

export type NatsClientOptions = {
    servers?: string
    getServers?: () => Promise<string>
    timeoutMs: number
    auth?: Pick<ConnectionOptions, 'user' | 'pass' | 'token' | 'authenticator'>
    getAuth?: () => Promise<NatsClientOptions['auth']>
}

export type NatsRequest<T> = {
    subject: string
    payload: unknown
    parse: (data: unknown) => T
    timeoutMs?: number
    origin?: string
    isCurrent?: () => boolean
}
