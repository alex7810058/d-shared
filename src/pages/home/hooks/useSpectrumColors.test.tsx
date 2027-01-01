import {renderHook} from '@testing-library/react'
import {expect, test} from 'vitest'

import {useSpectrumColors} from './useSpectrumColors'

test('читает восемь цветов кривых из CSS-токенов', () => {
    const {result} = renderHook(() => useSpectrumColors())
    expect(result.current).toEqual([
        '#1764b0',
        '#a23d12',
        '#177359',
        '#7447a8',
        '#a42960',
        '#566617',
        '#286f84',
        '#5e5c68',
    ])
})
