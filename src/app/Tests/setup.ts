import '@testing-library/jest-dom/vitest'
import {readFileSync} from 'node:fs'

import {cleanup} from '@testing-library/react'
import {afterEach, vi} from 'vitest'

import {useSchemeSelection} from '@/shared/lib/scheme-selection'

if (typeof document !== 'undefined') {
    const spectrumColorsStyle = document.createElement('style')
    spectrumColorsStyle.textContent = readFileSync(
        'src/app/styles/tokens/spectrum-colors.css',
        'utf8',
    )
    document.head.appendChild(spectrumColorsStyle)
}

vi.stubEnv('NATS_PUBLIC_NATS_URL', 'ws://nats.test.invalid')

// jsdom не наблюдает размеры DOM; Radix Checkbox использует этот API для скрытого input.
globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
}

// jsdom не реализует геометрию и захват указателя, используемые Radix Select.
if (typeof Element !== 'undefined') {
    Element.prototype.scrollIntoView = vi.fn<() => void>()
    Element.prototype.hasPointerCapture = vi.fn<() => boolean>(() => false)
    Element.prototype.setPointerCapture = vi.fn<() => void>()
    Element.prototype.releasePointerCapture = vi.fn<() => void>()
}

afterEach(() => {
    cleanup()
    useSchemeSelection.setState({kind: null})
})
