import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {loadAggregateScheme} from '@/entities/aggregate'
import {queryKeys} from '@/shared/api'
import {useSchemeSelection} from '@/shared/lib/scheme-selection'

import {useDiagnosisComparison} from '../hooks/useDiagnosisComparison'
import {SchemeActionsContext, type SchemeLeave} from '../model/scheme-actions'
import {DiagnosesTab} from './DiagnosesTab'

afterEach(() => {
    vi.restoreAllMocks()
    useSchemeSelection.setState({kind: null})
})

function Tab({uid, revision}: {uid: number; revision: number}) {
    const comparison = useDiagnosisComparison(uid)
    return (
        <DiagnosesTab
            uid={uid}
            revision={revision}
            calculating={revision === 0}
            completedRun={null}
            spectra={{aggregateName: 'Насос', open: () => {}}}
            comparison={comparison}
            schemeBottom={false}
            onSchemeBottomChange={() => {}}
        />
    )
}

async function setup() {
    const user = userEvent.setup()
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    for (const uid of [12, 13]) {
        const row = {
            id: uid,
            deleted_at: null,
            name: 'Насос',
            blocks: [],
            shafts: [
                {
                    id: '__fp__',
                    _texts: [
                        {
                            id: 'label',
                            text: 'Исходный текст',
                            placement: {functional: '(60,60)(120,80)'},
                        },
                    ],
                },
            ],
            transmissions: [],
            fulcrums: [{id: 'f', number: 1, placement: {functional: '(10,10)(50,50)'}}],
        }
        const data = await loadAggregateScheme(uid, [row], {
            functional: 'one.png',
            cinematic: '',
        })
        client.setQueryData(queryKeys.home.aggregateScheme(uid), {
            ...data,
            configurationRows: [row],
        })
        client.setQueryData(queryKeys.home.diagnosisHistory(uid), [])
        client.setQueryData(queryKeys.home.vibrationMeasurements(uid), [])
        client.setQueryData(queryKeys.home.latestDiagnosis(uid), null)
    }
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(34, 15, 400, 180),
    )
    const beforeLeave: SchemeLeave = {current: null}
    const actions = {
        beforeLeave,
        saving: false,
        showProperties: vi.fn<() => void>(),
        saveAnnotation: vi.fn<() => Promise<boolean>>(async () => true),
    }
    const panel = (uid: number, revision: number) => (
        <QueryClientProvider client={client}>
            <SchemeActionsContext.Provider value={actions}>
                <Tab uid={uid} revision={revision} />
            </SchemeActionsContext.Provider>
        </QueryClientProvider>
    )
    function load() {
        const img = screen.getByAltText('Функциональная схема')
        Object.defineProperties(img, {naturalWidth: {value: 400}, naturalHeight: {value: 180}})
        fireEvent.load(img)
    }
    async function menu() {
        fireEvent.contextMenu(screen.getByRole('button', {name: 'Выноска опоры 1'}))
        return screen.findByRole('menuitemcheckbox', {name: 'Выноска'})
    }
    const view = render(panel(12, 0))
    load()
    return {user, view, actions, panel, menu, beforeLeave, load}
}
test('Без сохранённого диагноза доступны последние спектры опоры', async () => {
    const {menu} = await setup()
    await menu()
    for (const name of ['Спектры', 'Спектры огиб.']) {
        expect(screen.getByRole('menuitem', {name})).not.toHaveAttribute('aria-disabled', 'true')
    }
})
test('Текст в черновике схемы переживает завершение расчёта', async () => {
    const {user, view, actions, panel} = await setup()
    await user.dblClick(screen.getByRole('button', {name: 'Исходный текст'}))
    const text = await screen.findByRole('textbox', {name: 'Текст'})
    await user.clear(text)
    await user.type(text, 'Черновик')
    view.rerender(panel(12, 1))
    expect(screen.getByRole('textbox', {name: 'Текст'})).toHaveValue('Черновик')
    expect(actions.saveAnnotation).not.toHaveBeenCalled()
})
test('Линия опоры в черновике схемы переживает завершение расчёта', async () => {
    const {user, view, actions, panel, menu, beforeLeave, load} = await setup()
    await user.click(await menu())
    view.rerender(panel(12, 1))
    load()
    expect(await menu()).not.toBeChecked()
    expect(beforeLeave.current).toBeTypeOf('function')
    await user.keyboard('{Escape}')
    view.rerender(panel(13, 1))
    load()
    expect(await menu()).toBeChecked()
    expect(beforeLeave.current).toBeNull()
    expect(actions.saveAnnotation).not.toHaveBeenCalled()
})
