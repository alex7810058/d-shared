import {expect, test} from 'vitest'

import {createUuid} from './uuid'

test('создаёт разные UUID v4 при отсутствии randomUUID в HTTP', () => {
    const original = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
    Object.defineProperty(crypto, 'randomUUID', {value: undefined, configurable: true})
    try {
        const first = createUuid()
        expect(first).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        )
        expect(createUuid()).not.toBe(first)
    } finally {
        if (original) Object.defineProperty(crypto, 'randomUUID', original)
        else Reflect.deleteProperty(crypto, 'randomUUID')
    }
})
