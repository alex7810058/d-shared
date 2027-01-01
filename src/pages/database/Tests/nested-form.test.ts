import {act, renderHook} from '@testing-library/react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {useNestedForm} from '../hooks/useNestedForm'
import type {DraftItem} from '../utils/utils'

afterEach(() => {
    vi.restoreAllMocks()
})

function setup(kind: 'bearings' | 'supplements', item: DraftItem) {
    const apply = vi.fn<(item: DraftItem) => void>()
    const setNestedOpen = vi.fn<(open: boolean) => void>()
    const warning = vi.spyOn(toast, 'warning').mockReturnValue('test')
    const {result, unmount} = renderHook(() =>
        useNestedForm({kind, item, apply, setNestedOpen, blockType: 'motor-sync'}),
    )
    const change = (key: string, value: unknown) => act(() => result.current.change(key, value))
    const submit = () => act(() => result.current.submit())
    return {result, apply, warning, change, submit, setNestedOpen, unmount}
}

test('неверное число щёток оставляет форму открытой, после исправления сохраняются связи и поля', async () => {
    const item = {id: 'x', shaft: 's', type: 'wheel', nblades: '256', nlamels: '0', nsticks: '5000'}
    const {result, apply, warning, change, submit, setNestedOpen, unmount} = setup(
        'supplements',
        item,
    )
    expect(setNestedOpen).toHaveBeenLastCalledWith(true)
    change('type', 'anchor')
    await submit()
    expect(apply).not.toHaveBeenCalled()
    expect(result.current.error).toBe('Укажите целое число щеток от −100 до 255.')
    expect(warning).toHaveBeenCalledWith(result.current.error)
    change('npoles', '-100')
    expect(result.current.error).toBeFalsy()
    await submit()
    expect(apply).toHaveBeenCalledWith({
        ...item,
        type: 'anchor',
        npoles: '-100',
        kind: 'sync',
        isNew: false,
    })
    unmount()
    expect(setNestedOpen).toHaveBeenLastCalledWith(false)
})

test('пустой подшипник не применяется, выбранная модель заменяет предыдущие поля', async () => {
    const {result, apply, change, submit} = setup('bearings', {
        id: 'b',
        fulcrum: 'f',
        ciid: ' ',
        d_in_mm: '0',
    })
    await submit()
    expect(apply).not.toHaveBeenCalled()
    expect(result.current.error).toBe('Выберите подшипник перед сохранением')
    const selected = {id: 'b', fulcrum: 'f', catalogItemId: 7, metadata: {keep: true}}
    change('__catalog__', selected)
    expect(result.current.error).toBeFalsy()
    await submit()
    expect(apply).toHaveBeenCalledWith({...selected, isNew: false})
})

test.each([{ciid: '6205'}, {d_in_mm: 25}, {axial_clearance_mm: '1'}])(
    'существующий подшипник без catalogItemId сохраняет параметры %o',
    async (fields) => {
        const item = {id: 'b', fulcrum: 'f', ...fields}
        const {apply, submit} = setup('bearings', item)
        await submit()
        expect(apply).toHaveBeenCalledWith({...item, isNew: false})
    },
)
