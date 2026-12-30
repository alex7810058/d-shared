import {config} from '@/shared/config'

import type {NatsClientOptions} from './model/types'

/** Проверяет доступы из Electron-моста или публичной web-конфигурации без сохранения в storage. */
export async function getNatsAuth(): Promise<NatsClientOptions['auth']> {
    const auth = (await window.desktop?.getNatsAuth()) ?? config.nats.webAuth
    if (auth === undefined) return undefined
    if (
        !auth ||
        typeof auth !== 'object' ||
        !('user' in auth) ||
        typeof auth.user !== 'string' ||
        !auth.user ||
        !('pass' in auth) ||
        typeof auth.pass !== 'string' ||
        !auth.pass
    ) {
        throw new Error('Некорректные данные авторизации NATS')
    }
    return {user: auth.user, pass: auth.pass}
}
