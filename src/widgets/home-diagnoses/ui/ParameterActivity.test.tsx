import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, renderHook, screen, waitFor} from '@testing-library/react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {parseDiagnosisHistory} from '@/entities/diagnosis'
import {resolveParameterTargets} from '@/entities/diagnosis/utils/diagnosis-targets'
import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

import {ParameterActivityContext, useParameterActivity} from '../hooks/useParameterActivity'
import {useSchemeDiagnosis} from '../hooks/useSchemeDiagnosis'
import {findParameterActivity} from '../utils/utils'
import {DiagnosisBlocks} from './DiagnosisBlocks'
import {DiagnosisParametersDialog} from './DiagnosisParametersDialog'

const row = {
    processorName: 'В.Виброскорость',
    pointNo: 2,
    targetNo: 0,
    referenceParameterId: 447,
    fulcrumId: 'f2',
    enabled: true,
}

function diagnosis(withValue: boolean) {
    const locator = {
        diagnosisParameterId: 10002,
        ...(!withValue ? {workingFulcrumId: 'f2', referenceParameterId: 447} : {}),
        parameterProcessorName: row.processorName,
        selectedFulcrumNo: 2,
        selectedTargetNo: 0,
        selectedRouteItemId: 1021,
        locatorConfiguredEnabled: true,
        parameterRuntimeEnabled: withValue,
        isEnabled: withValue,
    }
    const state = {
        routeItemId: 1021,
        diagnosisParameterId: 10002,
        locatorFulcrumNo: 2,
        locatorTargetNo: 0,
        processorName: row.processorName,
        status: 'Calculated',
        value: 8,
        effectiveLimits: {referenceParameterId: 447},
    }
    const resultPayload = {
        states: [
            {...state, routeItemId: 1011, diagnosisParameterId: 10001, locatorFulcrumNo: 1},
            ...(withValue ? [state] : []),
        ],
        legacyStates: [43, 38].map((id) => ({
            diagnosisStateId: id,
            diagnosisStateName: 'Правило ' + id,
            associations: [{locators: [locator]}],
        })),
    }
    return parseDiagnosisHistory(
        [{uid: 1, date: '2026-12-26T00:00:00Z', technical: {resultPayload}}],
        1,
    )!
}

function Tables({dialog = false, withValue = true}) {
    const activity = useParameterActivity(1, true)
    const result = diagnosis(withValue)
    return (
        <ParameterActivityContext.Provider value={activity}>
            <DiagnosisBlocks blocks={result.blocks} />
            <DiagnosisParametersDialog
                number={dialog ? 2 : null}
                close={() => undefined}
                incomplete={false}
                parameters={result.parameters!.filter((p) => p.fulcrumNumber === 2)}
            />
        </ParameterActivityContext.Provider>
    )
}
afterEach(() => {
    vi.restoreAllMocks()
})

test('Оба правила и список по опоре читают и меняют одну настройку, архив остаётся прежним', async () => {
    let enabled = true
    const requests = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.setDiagnosticParameterActivity) enabled = !enabled
        return parse({
            uid: 1,
            parameters: [
                {...row, enabled},
                {...row, fulcrumId: 'f1', pointNo: 1},
            ],
        })
    })
    const client = new QueryClient()
    const {rerender, unmount} = render(
        <QueryClientProvider client={client}>
            <Tables />
        </QueryClientProvider>,
    )
    fireEvent.click(screen.getByText('Блок не указан'))
    for (const id of [43, 38]) fireEvent.click(screen.getByText('Правило ' + id))
    const checks = screen.getAllByRole('checkbox')
    expect(checks).toHaveLength(2)
    await waitFor(() => expect(checks[0]).toBeEnabled())
    fireEvent.click(checks[0]!)
    await waitFor(() => expect(checks[1]).not.toBeChecked())
    expect(requests).toHaveBeenLastCalledWith(
        {
            iface: apiIfaces.unit,
            method: apiMethods.setDiagnosticParameterActivity,
            data: {uid: 1, ...row, enabled: false},
        },
        expect.any(Function),
    )
    expect(screen.getAllByText('8')).toHaveLength(2)
    rerender(
        <QueryClientProvider client={client}>
            <Tables dialog withValue={false} />
        </QueryClientProvider>,
    )
    const checkbox = await screen.findByRole('checkbox')
    expect(checkbox).not.toBeChecked()
    fireEvent.click(checkbox)
    await waitFor(() => expect(checkbox).toBeChecked())
    expect(requests).toHaveBeenLastCalledWith(
        {
            iface: apiIfaces.unit,
            method: apiMethods.setDiagnosticParameterActivity,
            data: {uid: 1, ...row},
        },
        expect.any(Function),
    )
    unmount()
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Tables dialog withValue={false} />
        </QueryClientProvider>,
    )
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked())
    expect(requests).toHaveBeenLastCalledWith(
        {iface: apiIfaces.unit, method: apiMethods.getDiagnosticParameterActivity, data: {uid: 1}},
        expect.any(Function),
    )
})

test('Неоднозначный адрес оставляет видимой причину и не отправляет запись', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) =>
            parse({uid: 1, parameters: [{...row, reason: 'Неоднозначная опора'}]}),
        )
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Tables dialog />
        </QueryClientProvider>,
    )
    const check = await screen.findByTitle('Неоднозначная опора')
    expect(check).toBeDisabled()
    fireEvent.click(check)
    expect(request).toHaveBeenCalledTimes(1)
})

test('После перенумерации повторное включение адресовано той же физической опоре', async () => {
    const moved = {...row, pointNo: 1}
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse({
            uid: 1,
            parameters: [
                {...row, fulcrumId: 'f1'},
                {...moved, enabled: args.method === apiMethods.setDiagnosticParameterActivity},
            ],
        }),
    )
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Tables dialog withValue={false} />
        </QueryClientProvider>,
    )
    const checkbox = await screen.findByRole('checkbox')
    await waitFor(() => expect(checkbox).toBeEnabled())
    expect(checkbox).not.toBeChecked()
    fireEvent.click(checkbox)
    await waitFor(() => expect(checkbox).toBeChecked())
    expect(request).toHaveBeenLastCalledWith(
        {
            iface: apiIfaces.unit,
            method: apiMethods.setDiagnosticParameterActivity,
            data: {uid: 1, ...moved},
        },
        expect.any(Function),
    )
})

test('Все параметры на схеме следуют за постоянной опорой после обмена номеров', () => {
    const client = new QueryClient()
    vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Архивная конфигурация отсутствует'))
    const result = diagnosis(false)
    const {result: scheme} = renderHook(
        () => useSchemeDiagnosis(1, result.blocks, result.parameters!),
        {
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        },
    )
    act(() => scheme.current.select({kind: 'fulcrum', id: 'f1'}, 'Опора 2', true, 2))
    expect(scheme.current.selectedParameters.some((p) => p.source?.fulcrumId === 'f2')).toBe(false)
    act(() => scheme.current.select({kind: 'fulcrum', id: 'f2'}, 'Опора 1', true, 1))
    expect(scheme.current.selectedParameters.some((p) => p.source?.fulcrumId === 'f2')).toBe(true)
})

test('Обычный выбор опоры учитывает обмен номеров и замену опоры', () => {
    const parameter = diagnosis(false).blocks[0]!.defects[0]!.parameters[0]!
    const resolve = (id: string) =>
        resolveParameterTargets(
            [parameter],
            {
                uid: 1,
                blocks: [],
                diagnosticStates: [],
                targetObjects: [1, 2].map((pointNo) => ({
                    pointNo,
                    targetNo: 0,
                    targetEntryNo: 3,
                    objectOffset: pointNo,
                    blockNumber: 1,
                    shaftPosition: 0,
                    elementNumber: 0,
                })),
            },
            [{name: row.processorName, entry: 3}],
            {
                id: 1,
                name: 'Тест',
                deleted_at: null,
                shafts: [],
                blocks: [],
                transmissions: [],
                fulcrums: [
                    {id: 'f1', number: 2},
                    {id, number: 1},
                ],
            },
        )[0]!
    expect(resolve('f2').schemeTarget).toEqual({kind: 'fulcrum', id: 'f2'})
    expect(resolve('replacement').schemeTarget).toBeUndefined()
})

test('Сохранение агрегата сбрасывает адреса, при ошибке чтения есть одно сообщение', async () => {
    const client = new QueryClient({defaultOptions: {queries: {staleTime: 60000}}})
    client.setQueryData(queryKeys.home.parameterActivity(1), [row])
    await client.invalidateQueries({queryKey: queryKeys.home.concreteConfiguration(1)})
    expect(client.getQueryState(queryKeys.home.parameterActivity(1))?.isInvalidated).toBe(true)
    const error = vi.spyOn(toast, 'error').mockReturnValue(1)
    vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Ошибка чтения'))
    render(
        <QueryClientProvider client={client}>
            <Tables dialog />
        </QueryClientProvider>,
    )
    await waitFor(() => expect(error).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('checkbox')).toBeDisabled()
})

test('Когда все ДП отключены, нулевой результат не означает исправность', () => {
    const resultPayload = {
        comment: 'Состояние агрегата не оценено. Все диагностические параметры отключены.',
        states: [],
        calculationTrace: {parameterTotalCount: 1, parameterEnabledCount: 0},
        runtimeCompleteness: {classification: 'no-runtime-dp-states'},
        legacyStates: [
            {
                diagnosisStateId: 1,
                diagnosisStateName: 'Дефект',
                strengthState: 'None',
                probability: 0,
                strength: 0,
                associations: [
                    {
                        relation: 'or',
                        locators: [
                            {
                                workingFulcrumId: 'f2',
                                referenceParameterId: 447,
                                parameterProcessorName: row.processorName,
                                selectedFulcrumNo: 2,
                                selectedTargetNo: 0,
                                parameterRuntimeEnabled: false,
                                isEnabled: false,
                            },
                        ],
                    },
                ],
            },
        ],
    }
    const result = parseDiagnosisHistory(
        [{uid: 1, date: '2026-12-26', technical: {resultPayload}}],
        1,
    )!
    expect(result.blocks[0]!.defects[0]).toMatchObject({
        status: 'no-data',
        hasEnoughData: false,
        strengthLevel: null,
        probabilityLevel: null,
    })
    expect(result.parameters).toHaveLength(1)
    expect(result.information?.[0]?.title).toBe(resultPayload.comment)
})

test('Для старой записи требуется однозначное совпадение, для новой запрещена подмена опоры', () => {
    const old = {processorName: row.processorName, pointNo: 2, targetNo: 0}
    const other = {...row, referenceParameterId: 448}
    expect(findParameterActivity(old, [row])).toEqual(row)
    expect(findParameterActivity(old, [row, other])).toBeUndefined()
    expect(findParameterActivity({...old, referenceParameterId: 447}, [other])).toBeUndefined()
    expect(findParameterActivity(row, [{...row, fulcrumId: 'new'}])).toBeUndefined()
    expect(findParameterActivity(row, [{...row, targetNo: 1}])).toBeUndefined()
})
