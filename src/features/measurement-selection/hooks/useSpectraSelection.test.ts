import {act, renderHook} from '@testing-library/react'
import {expect, test} from 'vitest'

import {useSpectraSelection} from './useSpectraSelection'

test('сохраняет скрытую опору при добавлении видимой', () => {
    const {result, rerender} = renderHook(
        ({visible}) => useSpectraSelection(visible, {retainHidden: true}),
        {initialProps: {visible: ['1', '2', '3']}},
    )
    const click = {ctrlKey: false, metaKey: false, shiftKey: false} as React.MouseEvent
    act(() => result.current.select('1', click, true))
    act(() => result.current.select('2', click, true))
    rerender({visible: ['1', '3']})
    act(() => result.current.select('3', click, true))
    rerender({visible: ['1', '2', '3']})
    expect(result.current.keys).toEqual(new Set(['1', '2', '3']))
})
