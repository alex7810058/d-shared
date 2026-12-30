import {afterEach, expect, test, vi} from 'vitest'

import {getNatsAuth} from '../auth'

afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
})

test('получает и проверяет доступы через runtime-мост', async () => {
    vi.stubGlobal('desktop', {getNatsAuth: async () => ({user: 'test-user', pass: 'test-pass'})})
    await expect(getNatsAuth()).resolves.toEqual({user: 'test-user', pass: 'test-pass'})
})

test('отклоняет некорректные данные из runtime-моста', async () => {
    vi.stubGlobal('desktop', {getNatsAuth: async () => ({user: 'test-user'})})
    await expect(getNatsAuth()).rejects.toThrow('Некорректные данные авторизации')
})

test('без Electron сохраняет возможность подключения без авторизации', async () => {
    vi.stubGlobal('desktop', undefined)
    await expect(getNatsAuth()).resolves.toBeUndefined()
})

test('web-сборка использует явно опубликованные транспортные доступы', async () => {
    vi.stubGlobal('desktop', undefined)
    vi.stubEnv('MODE', 'web')
    vi.stubEnv('NATS_PUBLIC_USER', 'web-user')
    vi.stubEnv('NATS_PUBLIC_PASSWORD', 'web-pass')
    await expect(getNatsAuth()).resolves.toEqual({user: 'web-user', pass: 'web-pass'})
})

test('web-сборка отклоняет неполные доступы', async () => {
    vi.stubGlobal('desktop', undefined)
    vi.stubEnv('MODE', 'web')
    vi.stubEnv('NATS_PUBLIC_USER', 'web-user')
    vi.stubEnv('NATS_PUBLIC_PASSWORD', undefined)
    await expect(getNatsAuth()).rejects.toThrow('Некорректные данные авторизации')
})

test('Electron-мост имеет приоритет над публичными web-доступами', async () => {
    vi.stubGlobal('desktop', {getNatsAuth: async () => ({user: 'desktop', pass: 'desktop-pass'})})
    vi.stubEnv('MODE', 'web')
    vi.stubEnv('NATS_PUBLIC_USER', 'web-user')
    vi.stubEnv('NATS_PUBLIC_PASSWORD', 'web-pass')
    await expect(getNatsAuth()).resolves.toEqual({user: 'desktop', pass: 'desktop-pass'})
})
