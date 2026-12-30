import {config} from '@/shared/config'
import {createUuid} from '@/shared/lib/uuid'

import {natsClient} from './nats'

type ProtocolResult = {data: unknown} | {error: unknown}

/** Открывает одноразовую подписку до отправки задания и освобождает её при отмене или тайм-ауте. */
export async function receiveReport(signal: AbortSignal, send: (topic: string) => Promise<void>) {
    const nc = await natsClient.getConnection()
    signal.throwIfAborted()
    const topic = `${config.diezApi.subjectPrefix}.report.gui-${createUuid()}`
    let receive!: (result: ProtocolResult) => void
    const result = new Promise<ProtocolResult>((resolve) => {
        receive = resolve
    })
    const subscription = nc.subscribe(topic, {
        max: 1,
        callback(error, message) {
            if (error) {
                receive({error})
                return
            }
            try {
                receive({data: message.json<unknown>()})
            } catch (error) {
                receive({error})
            }
        },
    })
    const abort = () => {
        subscription.unsubscribe()
        receive({error: signal.reason})
    }
    signal.addEventListener('abort', abort, {once: true})
    const timeout = setTimeout(
        () => receive({error: new Error('Не удалось получить документ за отведённое время')}),
        config.diezApi.protocolTimeoutMs,
    )
    try {
        await nc.flush()
        signal.throwIfAborted()
        await send(topic)
        const terminal = await result
        signal.throwIfAborted()
        if ('error' in terminal) throw terminal.error
        return terminal.data
    } finally {
        clearTimeout(timeout)
        signal.removeEventListener('abort', abort)
        if (!signal.aborted) subscription.unsubscribe()
    }
}
