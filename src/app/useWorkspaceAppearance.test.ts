import {act, renderHook} from '@testing-library/react'
import {expect, test, vi} from 'vitest'

import {defaultAppearance, saveApplicationSettings} from '@/entities/application-settings'

import {useWorkspaceAppearance} from './useWorkspaceAppearance'

test('после загрузки профиля изменение прогноза и шрифта не перерисовывает рабочее окно', () => {
    const userId = 149
    localStorage.setItem(
        'diez.workspace.149.settings',
        JSON.stringify({appearance: defaultAppearance}),
    )
    const render = vi.fn<typeof useWorkspaceAppearance>(useWorkspaceAppearance)
    renderHook(render, {initialProps: userId})
    expect(document.body.style.getPropertyValue('--workspace-window')).toBe(
        defaultAppearance.windowBackground,
    )
    render.mockClear()
    act(() => {
        saveApplicationSettings(userId, {prognosis: {maxDepth: 14}})
    })
    act(() => {
        saveApplicationSettings(userId, {appearance: {...defaultAppearance, fontSize: 12}})
    })
    expect(render).not.toHaveBeenCalled()
    act(() => {
        saveApplicationSettings(userId, {
            appearance: {...defaultAppearance, windowBackground: '#ccbbaa'},
        })
    })
    expect(document.body.style.getPropertyValue('--workspace-window')).toBe('#ccbbaa')
})

test('фон окон и порталов меняется только по профилю текущего оператора и снимается при выходе', () => {
    const value = (name: string) => document.body.style.getPropertyValue(name)
    const {rerender, unmount} = renderHook(useWorkspaceAppearance, {initialProps: 147})
    expect(value('--workspace-window')).toBe('')
    expect(value('--workspace-dialog')).toBe('')
    act(() => {
        saveApplicationSettings(147, {
            appearance: {
                ...defaultAppearance,
                windowBackground: '#ccbbaa',
                dialogBackground: '#ddeeff',
            },
        })
    })
    expect(value('--workspace-window')).toBe('#ccbbaa')
    expect(value('--workspace-dialog')).toBe('#ddeeff')
    rerender(148)
    expect(value('--workspace-window')).toBe('')
    expect(value('--workspace-dialog')).toBe('')
    rerender(147)
    expect(value('--workspace-window')).toBe('#ccbbaa')
    unmount()
    expect(value('--workspace-window')).toBe('')
    expect(value('--workspace-dialog')).toBe('')
})
