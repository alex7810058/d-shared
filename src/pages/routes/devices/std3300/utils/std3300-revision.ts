import {sha256} from '@noble/hashes/sha256'
import {bytesToHex} from '@noble/hashes/utils'

import type {Json} from '../../../model/types'

/** Сериализует JSON в порядковой сортировке ключей, используемой API СТД-3300. */
export function serializeStd3300Json(value: Json): string {
    if (Array.isArray(value)) return '[' + value.map(serializeStd3300Json).join(',') + ']'
    if (value !== null && typeof value === 'object')
        return (
            '{' +
            Object.keys(value)
                .sort()
                .map((key) => JSON.stringify(key) + ':' + serializeStd3300Json(value[key]!))
                .join(',') +
            '}'
        )
    return JSON.stringify(value)
}

/** Возвращает SHA-256 подготовленных строк контракта в верхнем регистре. */
export function std3300RevisionSha256(text: string) {
    return bytesToHex(sha256(text)).toUpperCase()
}
