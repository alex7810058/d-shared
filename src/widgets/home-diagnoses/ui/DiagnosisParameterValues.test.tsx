import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {diezApi} from '@/shared/api'

import {ParameterActivityContext, useParameterActivity} from '../hooks/useParameterActivity'
import {TemporaryParameterValues} from '../hooks/useTemporaryParameterValues'
import {DiagnosisParametersDialog} from './DiagnosisParametersDialog'
import {DiagnosisParameterTable} from './DiagnosisParameterTable'

const row = {
    processorName: 'Скорость',
    referenceParameterId: 447,
    fulcrumId: 'f',
    pointNo: 2,
    targetNo: 3,
    enabled: true,
}
const scalar = {...row, processorName: 'Азимут', referenceParameterId: 7}
const next = {...row, targetNo: 4}
const parameters = [row, scalar, next, row].map((source, i) => ({
    name: source.processorName,
    source,
    value: i + 1,
    high: 6,
    low: null,
}))

function Tables({uid, date, runId}: {uid: number; date: string; runId: number}) {
    const activity = useParameterActivity(uid, true)
    return (
        <TemporaryParameterValues uid={uid} date={date} runId={runId}>
            <ParameterActivityContext.Provider value={activity}>
                <DiagnosisParameterTable parameters={parameters} onSelect={() => undefined} />
                <DiagnosisParameterTable
                    parameters={parameters}
                    compact
                    onSelect={() => undefined}
                />
            </ParameterActivityContext.Provider>
        </TemporaryParameterValues>
    )
}

const sessionId = useSessionStore.getState().sessionId
afterEach(() => {
    vi.restoreAllMocks()
    act(() => useSessionStore.setState({sessionId}))
})

function mockActivity() {
    const requests = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse({
            uid: (args.data as {uid: number}).uid,
            parameters: [row, scalar, next],
            highLimits: [row, next].map((r) => ({...r, highLimit: null})),
        }),
    )
    return requests
}

async function setup() {
    const client = new QueryClient()
    const requests = mockActivity()
    const show = (uid = 8, runId = 1, date = '2026-12-28') => (
        <QueryClientProvider client={client}>
            <Tables uid={uid} date={date} runId={runId} />
        </QueryClientProvider>
    )
    const result = render(show())
    await screen.findAllByRole('button', {name: 'Верхняя уставка Скорость'})
    const first = within(screen.getAllByRole('table')[0]!)
    const second = within(screen.getAllByRole('table')[1]!)
    return {user: userEvent.setup(), requests, first, second, show, ...result}
}

test('Оба списка сортируют по имени, временное значение доступно в двух окнах только для данной цели', async () => {
    const {user, first, second, requests} = await setup()
    expect(first.getAllByRole('row')[1]).toHaveTextContent('Азимут')
    await user.click(first.getByText('1'))
    expect(first.queryByRole('textbox')).toBeNull()
    await user.click(first.getByText('1'))
    const input = first.getByRole('textbox', {name: 'Значение Скорость'})
    expect(input).toHaveFocus()
    await user.keyboard('7,25{Enter}')
    for (const list of [first, second]) {
        expect(list.getByText('7,25')).toBeVisible()
        expect(list.getByText('3')).toBeVisible()
        expect(list.getByText('4')).toBeVisible()
        expect(list.getByLabelText('Показать: Значение выше верхней уставки')).toBeVisible()
    }
    expect(requests).toHaveBeenCalledTimes(1)
    expect(parameters[0]!.value).toBe(1)
})

test('Скалярный параметр остаётся только для чтения, отмена, ноль и пустая строка сохраняют прежнее значение', async () => {
    const {user, first} = await setup()
    await user.dblClick(first.getByText('2'))
    expect(first.queryByRole('textbox')).toBeNull()
    await user.dblClick(first.getByText('1'))
    await user.keyboard('5{Escape}')
    for (const value of ['0', '', '1e100', 'текст']) {
        await user.click(first.getByText('1'))
        const field = first.getByRole('textbox')
        fireEvent.change(field, {target: {value}})
        fireEvent.blur(field)
        expect(first.getByText('1')).toBeVisible()
    }
})

test('Правка сбрасывается при выборе другого расчёта, даты, агрегата и смене сеанса', async () => {
    const {first, second, user, show, rerender} = await setup()
    for (const reset of [
        () => rerender(show(8, 2)),
        () => rerender(show(8, 2, '2026-12-27')),
        () => rerender(show(9, 2, '2026-12-27')),
        () => act(() => useSessionStore.setState({sessionId: Symbol()})),
    ]) {
        await user.click(first.getByText('2'))
        await user.dblClick(first.getByText('1'))
        await user.keyboard('-4.5{Enter}')
        expect(second.getByText('-4,5')).toBeVisible()
        reset()
        expect(second.getByText('1')).toBeVisible()
        await first.findAllByRole('button', {name: 'Верхняя уставка Скорость'})
    }
})

test.each(['Значение', 'Верхняя уставка'])(
    'Esc в поле «%s» отменяет только ввод, повторный Esc закрывает список',
    async (column) => {
        const requests = mockActivity()
        const close = vi.fn<() => void>()
        const user = userEvent.setup()
        function List() {
            const activity = useParameterActivity(8, true)
            return (
                <TemporaryParameterValues uid={8} date="2026-12-28" runId={1}>
                    <ParameterActivityContext.Provider value={activity}>
                        <DiagnosisParametersDialog
                            number={2}
                            close={close}
                            incomplete={false}
                            parameters={[parameters[0]!]}
                        />
                    </ParameterActivityContext.Provider>
                </TemporaryParameterValues>
            )
        }
        render(
            <QueryClientProvider client={new QueryClient()}>
                <List />
            </QueryClientProvider>,
        )
        const button = await screen.findByRole('button', {name: new RegExp(column + ' Скорость')})
        await user.click(button)
        if (column === 'Значение') await user.click(button)
        expect(screen.getByRole('textbox')).toHaveFocus()
        await user.keyboard('9{Escape}')
        expect(close).not.toHaveBeenCalled()
        expect(screen.queryByRole('textbox')).toBeNull()
        expect(screen.getByText('1')).toBeVisible()
        expect(screen.getByText('6')).toBeVisible()
        await user.keyboard('{Escape}')
        expect(close).toHaveBeenCalledOnce()
        expect(requests).toHaveBeenCalledTimes(1)
    },
)
