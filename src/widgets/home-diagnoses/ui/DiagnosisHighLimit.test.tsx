import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

import {ParameterActivityContext, useParameterActivity} from '../hooks/useParameterActivity'
import {DiagnosisParameterTable} from './DiagnosisParameterTable'

const address = {fulcrumId: 'f1', referenceParameterId: 27, targetNo: 0}
const row = {...address, processorName: 'Амплитуда', pointNo: 1}
const other = {...row, fulcrumId: 'f2', pointNo: 2}
const rows = [row, other, {...row, targetNo: 1}]
const parameter = {source: row, name: row.processorName, value: 8, low: 0, high: 5}

function Table() {
    const activity = useParameterActivity(1407, true)
    return (
        <ParameterActivityContext.Provider value={activity}>
            <DiagnosisParameterTable parameters={[parameter]} onSelect={() => undefined} />
        </ParameterActivityContext.Provider>
    )
}

function show(allow = true) {
    const client = new QueryClient()
    let saved: number | null = null
    const requests = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.setDiagnosticParameterHighLimit) {
            saved = (args.data as {highLimit: number | null}).highLimit
            return parse({uid: 1407})
        }
        return parse({
            uid: 1407,
            parameters: rows.map((r) => ({...r, enabled: true})),
            highLimits: allow ? rows.map((r) => ({...r, highLimit: saved})) : [],
        })
    })
    render(
        <QueryClientProvider client={client}>
            <Table />
        </QueryClientProvider>,
    )
    return {client, requests}
}

async function edit(text: string) {
    fireEvent.click(await screen.findByRole('button', {name: 'Верхняя уставка Амплитуда'}))
    const input = screen.getByRole('textbox')
    await waitFor(() => expect(input).toHaveFocus())
    fireEvent.change(input, {target: {value: text}})
    fireEvent.blur(input)
    return screen.findByRole('dialog')
}

afterEach(() => {
    vi.restoreAllMocks()
})

test('Уставка на сеанс не меняет архив и передаётся только для одноимённых ДП с той же целью', async () => {
    const {client, requests} = show()
    await edit('7,5')
    fireEvent.click(screen.getByRole('checkbox', {name: 'Для всего агрегата'}))
    fireEvent.click(screen.getByRole('button', {name: 'Временно'}))
    await waitFor(() =>
        expect(client.getQueryData(queryKeys.home.temporaryHighLimits(1407))).toEqual([
            {...address, highLimit: 7.5},
            {...address, fulcrumId: 'f2', highLimit: 7.5},
        ]),
    )
    expect(requests).toHaveBeenCalledTimes(1)
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText(/7,5/)).toBeInTheDocument()
    expect(parameter.high).toBe(5)
    expect(client.getQueryData(queryKeys.home.temporaryHighLimits(1408))).toBeUndefined()
})

test('Сохранение и восстановление постоянной уставки обновляют настройку, отмена её не меняет', async () => {
    const {requests} = show()
    await edit('9')
    fireEvent.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(requests).toHaveBeenCalledTimes(1)
    await edit('6')
    fireEvent.click(screen.getByRole('button', {name: 'Постоянно'}))
    await waitFor(() =>
        expect(requests).toHaveBeenCalledWith(
            {
                iface: apiIfaces.unit,
                method: apiMethods.setDiagnosticParameterHighLimit,
                data: {uid: 1407, ...row, wholeUnit: false, highLimit: 6},
            },
            expect.any(Function),
        ),
    )
    await screen.findByText(/6 \*/)
    await edit('')
    fireEvent.click(screen.getByRole('button', {name: 'ОК'}))
    await waitFor(() =>
        expect(requests).toHaveBeenCalledWith(
            {
                iface: apiIfaces.unit,
                method: apiMethods.setDiagnosticParameterHighLimit,
                data: {uid: 1407, ...row, wholeUnit: false, highLimit: null},
            },
            expect.any(Function),
        ),
    )
    await waitFor(() => expect(screen.queryByText(/6 \*/)).not.toBeInTheDocument())
    expect(parameter.high).toBe(5)
})

test('Оператор может сохранить временную уставку постоянно без повторного набора числа', async () => {
    const {requests, client} = show()
    await edit('8')
    fireEvent.click(screen.getByRole('button', {name: 'Временно'}))
    await screen.findByText(/8 \*/)
    fireEvent.click(screen.getByRole('button', {name: 'Верхняя уставка Амплитуда'}))
    const input = screen.getByRole('textbox')
    expect(input).toHaveValue('8')
    fireEvent.keyDown(input, {key: 'Enter'})
    fireEvent.click(await screen.findByRole('button', {name: 'Постоянно'}))
    await waitFor(() =>
        expect(client.getQueryData(queryKeys.home.temporaryHighLimits(1407))).toEqual([]),
    )
    expect(requests).toHaveBeenCalledWith(
        {
            iface: apiIfaces.unit,
            method: apiMethods.setDiagnosticParameterHighLimit,
            data: {uid: 1407, ...row, wholeUnit: false, highLimit: 8},
        },
        expect.any(Function),
    )
})

test('Скалярный параметр и старый API не открывают ввод уставки', async () => {
    show(false)
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeEnabled())
    expect(screen.queryByRole('button', {name: /Верхняя уставка/})).not.toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
})
