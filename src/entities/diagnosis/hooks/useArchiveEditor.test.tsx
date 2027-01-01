import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react'
import {expect, test} from 'vitest'

import type {DiagnosisRun} from '../model/diagnosis'
import {useArchiveEditor} from './useArchiveEditor'

test('Поздний ответ истории заполняет комментарий выбранного ID и сохраняет начатую правку', async () => {
    const client = new QueryClient()
    const selected = {id: 41, date: '2026-12-10T12:58:07Z'}
    const other = {...selected, id: 42, comment: 'Другой диагноз'}
    const {result, rerender} = renderHook(
        (runs: DiagnosisRun[]) => useArchiveEditor(1407, runs, () => undefined),
        {
            initialProps: [] as DiagnosisRun[],
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        },
    )
    act(() => result.current.reset(selected))
    rerender([other, {...selected, comment: 'Архивный текст'}])
    expect(result.current.form.getValues('comment')).toBe('Архивный текст')
    expect(result.current.form.getFieldState('comment').isDirty).toBe(false)

    act(() => result.current.form.setValue('comment', 'Черновик', {shouldDirty: true}))
    rerender([other, {...selected, comment: 'Изменение из архива'}])
    expect(result.current.form.getValues('comment')).toBe('Черновик')
    expect(result.current.form.getFieldState('comment').isDirty).toBe(true)
    rerender([other])
    await act(() => result.current.select(other))
    expect(result.current.form.getValues('comment')).toBe('Черновик')
    expect(result.current.selected).toBeUndefined()
    rerender([other, selected])
    expect(result.current.selected?.id).toBe(selected.id)
    expect(result.current.form.getValues('comment')).toBe('Черновик')
})
