import type {apiIfaces} from '../../api-ifaces'
import type {apiMethods} from '../../api-methods'

export type DiezApiOptions = {
    subjectPrefix: string
    application: string
    registrationTimeoutMs: number
    requestTimeoutMs: number
    heartbeatIntervalMs: number
}

export type ApiRequest = {
    iface: string
    method: string
    data?: unknown
    where?: string
    sort?: 'id'
    include?: string[]
    fields?: string[]
    params?: Record<string, unknown>
}

export type ApiRegistrationRequest = {
    guid: string
}

export type ApiRegistrationConfirmation = {
    iface: typeof apiIfaces.sys
    method: typeof apiMethods.setApiServer
}
