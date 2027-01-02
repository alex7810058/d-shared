import {expect, test} from 'vitest'

import {float32Payload, float64Payload} from '../Tests/fixtures'
import {decodeFloatPayload} from './float-payload'

test('декодирует float32 и float64 little-endian', () => {
    expect(Array.from(decodeFloatPayload(float32Payload([1.5, -2]), 'float32le-base64', 2))).toEqual([
        1.5, -2,
    ])
    expect(Array.from(decodeFloatPayload(float64Payload([1.5, -2]), 'float64le-base64', 2))).toEqual([
        1.5, -2,
    ])
})

test('отклоняет unsupported encoding и несогласованную длину', () => {
    expect(() => decodeFloatPayload('', 'float16le-base64', 0)).toThrow('Unsupported encoding')
    expect(() => decodeFloatPayload(float64Payload([1]), 'float64le-base64', 2)).toThrow(
        'Invalid payload length',
    )
})

test('отклоняет некорректное sample count', () => {
    expect(() => decodeFloatPayload('', 'float64le-base64', -1)).toThrow('Invalid sample count')
    expect(() => decodeFloatPayload('', 'float64le-base64', 1.5)).toThrow('Invalid sample count')
})
