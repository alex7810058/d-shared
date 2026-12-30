import {deadline, type NatsConnection} from '@nats-io/nats-core'

import {createUuid} from '@/shared/lib/uuid'

import {logApiMessage, logNatsMessage} from '../nats/debug'
import type {ApiRegistrationRequest, DiezApiOptions} from './model/types'
import {isApiRegistrationConfirmation} from './utils/utils'

/** Регистрирует персональный subject по протоколу существующего API и поддерживает heartbeat. */
export function registerApiConnection(nc: NatsConnection, options: DiezApiOptions) {
    const guid = `${createUuid()}.${options.application}`
    const subject = `${options.subjectPrefix}.${guid}`
    let heartbeat: ReturnType<typeof setInterval> | undefined
    let closed = false
    let registrationConfirmed = false
    let resolveReady!: () => void
    let rejectReady!: (error: unknown) => void
    const confirmed = new Promise<void>((resolve, reject) => {
        resolveReady = resolve
        rejectReady = reject
    })
    const subscription = nc.subscribe(subject, {
        callback: (error, message) => {
            if (error) {
                rejectReady(error)
                return
            }
            try {
                const data = message.json<unknown>()
                if (isApiRegistrationConfirmation(data)) {
                    if (!registrationConfirmed || ('type' in data && data.type === 'error')) {
                        logApiMessage(subject, data)
                    }
                    registrationConfirmed = true
                    resolveReady()
                } else {
                    logApiMessage(subject, data)
                }
            } catch {
                rejectReady(new Error('Некорректное подтверждение регистрации API'))
            }
        },
    })
    const announce = (event?: string) => {
        if (!closed && !nc.isClosed()) {
            const payload: ApiRegistrationRequest = {guid}
            nc.publish(`${options.subjectPrefix}.connected`, JSON.stringify(payload))
            if (event) logNatsMessage(event, `${options.subjectPrefix}.connected`, payload)
        }
    }
    void nc
        .flush()
        .then(() => {
            if (closed) return
            announce('Регистрация API →')
            heartbeat = setInterval(announce, options.heartbeatIntervalMs)
        })
        .catch(rejectReady)

    return {
        subject,
        ready: deadline(confirmed, options.registrationTimeoutMs),
        close() {
            closed = true
            clearInterval(heartbeat)
            subscription.unsubscribe()
        },
    }
}
