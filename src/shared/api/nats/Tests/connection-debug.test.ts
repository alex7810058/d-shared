import {afterEach, expect, test, vi} from 'vitest'

import {monitorNatsConnection} from '../connection-debug'

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
})

test('не выводит события соединения', async () => {
    vi.stubEnv('NATS_PUBLIC_DEBUG', 'true')
    const group = vi.spyOn(console, 'groupCollapsed').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'groupEnd').mockImplementation(() => {})
    await monitorNatsConnection({
        async *status() {
            yield {type: 'disconnect', server: 'test.invalid'} as const
            yield {type: 'reconnecting'} as const
            yield {type: 'reconnect', server: 'test.invalid'} as const
        },
    })
    expect(group).not.toHaveBeenCalled()
})
