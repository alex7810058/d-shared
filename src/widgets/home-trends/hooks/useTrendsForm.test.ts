import {act, renderHook} from '@testing-library/react'
import {useController} from 'react-hook-form'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'

import {useTrendsForm} from './useTrendsForm'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

it('сохраняет изменения всех фильтров и восстанавливает календарные даты без смещения', () => {
    const {result, unmount} = renderHook(() => {
        const form = useTrendsForm(7)
        const group = useController({control: form.control, name: 'group'})
        return {form, group}
    })
    act(() => {
        result.current.form.setDate('start', new Date(2025, 0, 2))
        result.current.form.setDate('end', new Date(2025, 11, 31))
        result.current.group.field.onChange('Параметры U')
        result.current.form.setSelectedSupports([1, 2])
        result.current.form.setSelected(['parameter'])
    })
    unmount()
    const restored = renderHook(() => useTrendsForm(7))
    expect(restored.result.current).toMatchObject({
        start: new Date(2025, 0, 2),
        end: new Date(2025, 11, 31),
        group: 'Параметры U',
        selectedSupports: [1, 2],
        selected: ['parameter'],
    })
})

it('не использует прежний общий период и не сохраняет настройки без пользователя', () => {
    localStorage.setItem(
        'diez:home:trends:period',
        JSON.stringify({start: '2025-01-01', end: '2025-12-31'}),
    )
    const write = vi.spyOn(Storage.prototype, 'setItem')
    const {result} = renderHook(() => useTrendsForm(undefined))
    expect(result.current).toMatchObject({
        start: null,
        end: null,
        group: 'Вибрация',
        selected: [],
        selectedSupports: [],
    })
    act(() => result.current.setDate('start', new Date(2025, 0, 1)))
    expect(write).not.toHaveBeenCalled()
})

it('работает с недоступным localStorage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('denied')
    })
    const {result, unmount} = renderHook(() => useTrendsForm(7))
    act(() => result.current.setDate('start', new Date(2025, 0, 1)))
    expect(result.current.start).toEqual(new Date(2025, 0, 1))
    act(() => result.current.setShowSmoothed(false))
    unmount()
    expect(renderHook(() => useTrendsForm(7)).result.current.showSmoothed).toBe(false)
    expect(renderHook(() => useTrendsForm(8)).result.current.showSmoothed).toBe(true)
})

it('хранит прогноз отдельно для оператора даже без выбранного периода', () => {
    const first = renderHook(() => useTrendsForm(91))
    expect(first.result.current.showForecast).toBe(false)
    act(() => first.result.current.setShowForecast(true))
    first.unmount()
    expect(renderHook(() => useTrendsForm(91)).result.current.showForecast).toBe(true)
    expect(renderHook(() => useTrendsForm(92)).result.current.showForecast).toBe(false)
})

it('предупреждает один раз на каждый отказ сохранения настроек оператора', () => {
    const warn = vi.spyOn(toast, 'warning').mockReturnValue(1)
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('denied')
    })
    renderHook(() => useTrendsForm(undefined))
    expect(warn).not.toHaveBeenCalled()
    const {result} = renderHook(() => useTrendsForm(129))
    expect(warn).not.toHaveBeenCalled()
    act(() => result.current.setShowForecast(true))
    expect(warn).toHaveBeenCalledTimes(1)
    write.mockRestore()
    act(() => result.current.setShowForecast(false))
    expect(JSON.parse(localStorage.getItem('diez.workspace.129.trends')!)).toMatchObject({
        showForecast: false,
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('denied')
    })
    act(() => result.current.setShowForecast(true))
    expect(warn).toHaveBeenCalledTimes(2)
})
