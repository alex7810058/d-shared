import {fireEvent, render, screen} from '@testing-library/react'
import {expect, test, vi} from 'vitest'

import {diagnosisRepository, parseDiagnosisHistory} from '@/entities/diagnosis'
import {diezApi} from '@/shared/api'

import {filterDiagnosisBlocks} from '../utils/utils'
import {DiagnosisBlocks} from './DiagnosisBlocks'
import {FulcrumVibrationValues} from './FulcrumVibrationValues'

const date = '2026-12-26T00:00:00Z'
const blocks = [
    {id: 'a', name: 'Насос', order: 2},
    {id: 'b', name: 'Насос', order: 1},
]
const fulcrums = [
    {id: 'fa', blockId: 'a', pointNo: 1, order: 2},
    {id: 'fb', blockId: 'b', pointNo: 3, order: 1},
]
const locators = fulcrums.map(({id, pointNo}) => ({
    selectedFulcrumNo: pointNo,
    workingFulcrumId: id,
    selectedTargetNo: 0,
    parameterProcessorName: 'В.Виброскорость',
    selectedRouteItemId: pointNo,
}))
const payload = {
    configurationSnapshot: {
        blocks,
        fulcrums,
        diagnosticStates: [
            {id: 'da', blockId: 'a', order: 4, configuredStateOffset: -1, fulcrumIds: ['fa']},
            {id: 'db', blockId: 'b', order: 3, configuredStateOffset: -2, fulcrumIds: ['fb']},
            {
                id: 'cross',
                blockId: 'b',
                order: 1,
                configuredStateOffset: -3,
                fulcrumIds: ['fa', 'fb'],
            },
        ],
    },
    legacyStates: ['А', 'Б', 'Связь'].map((diagnosisStateName, i) => ({
        diagnosisStateId: 42,
        diagnosisArchiveOrder: i + 1,
        configuredStateOffset: -(i + 1),
        diagnosisStateName,
        probability: i === 1 ? 80 : 50,
        strengthState: 'Medium',
        associations: [{locators: i === 2 ? locators : []}],
    })),
    legacyDiagnosisArchiveStates: [1, 2, 3].map((order) => ({
        diagnosisStateId: 42,
        diagnosisArchiveOrder: order,
        configuredStateOffset: -order,
        diagnosisStateBlockName: 'Насос',
    })),
    missingProcessors: [
        {name: 'Отключённый', id: 'off', order: 2, blockId: 'b', blockName: 'Насос'},
    ],
    states: [3, 1].map((point) => ({
        routeItemId: point,
        locatorFulcrumNo: point,
        locatorTargetNo: 0,
        processorName: 'В.Виброскорость',
        value: point,
        status: 'Calculated',
    })),
}
const parse = (resultPayload: unknown) =>
    parseDiagnosisHistory([{uid: 2, date, technical: {resultPayload}}], 2)!

test('краткий и полный диагноз разделяют одноимённые блоки по ID и сохраняют порядок конфигурации', async () => {
    const request = vi.spyOn(diezApi, 'request')
    try {
        request.mockImplementationOnce(async (_, read) =>
            read([{id: 9, uid: 2, ts: date, ...payload}]),
        )
        request.mockImplementationOnce(async (_, read) =>
            read([{id: 9, uid: 2, ts: date, result_payload: JSON.stringify(payload)}]),
        )
        const latest = await diagnosisRepository.getLatest(2)
        const full = await diagnosisRepository.getById(2, {id: 9, date})
        for (const result of [latest, full]) {
            expect(result?.blocks.map((b) => [b.id, b.defects.map((d) => d.id)])).toEqual([
                ['b', ['cross', 'off', 'db']],
                ['a', ['da']],
            ])
            expect(result?.fulcrums?.map((f) => f.id)).toEqual(['fb', 'fa'])
            const cross = result?.blocks[0]?.defects[0]
            expect(cross?.fulcrumIds).toEqual(['fa', 'fb'])
            expect(cross?.parameters.map((p) => p.source?.fulcrumId)).toEqual(['fa', 'fb'])
        }
        expect(full.parameters?.map((p) => p.source?.fulcrumId)).toEqual(['fb', 'fa'])
        const sorted = filterDiagnosisBlocks(full.blocks, 'all', '', 'probability')
        expect(sorted[0]?.defects.map((d) => d.id)).toEqual(['db', 'cross', 'off'])
        render(<DiagnosisBlocks blocks={full.blocks} />)
        const titles = screen.getAllByText('Насос')
        fireEvent.click(titles[0]!)
        expect(screen.getByText('Связь')).toBeVisible()
        expect(screen.queryByText('А')).toBeNull()
        fireEvent.click(titles[1]!)
        expect(screen.getByText('А')).toBeVisible()
        expect(screen.getAllByText('Связь')).toHaveLength(1)
    } finally {
        request.mockRestore()
    }
})

test('порядок опор последнего диагноза сохраняется при изменении текущей конфигурации', () => {
    render(<FulcrumVibrationValues runs={[parse(payload)]} fulcrums={[1, 3]} />)
    expect(screen.getAllByText(/^Опора /).map((node) => node.textContent)).toEqual([
        'Опора 3',
        'Опора 1',
    ])
})

test('без снимка архив сохраняет прежнюю группировку по имени и порядок строк', () => {
    const result = parse({...payload, configurationSnapshot: undefined})
    expect(result.blocks).toHaveLength(1)
    expect(result.blocks[0]?.defects.map((d) => d.name)).toEqual(['А', 'Б', 'Связь', 'Отключённый'])
    expect(result.fulcrums).toBeUndefined()
})

test('ДП вне правила получает ID опоры только при однозначном номере внутри снимка', () => {
    const isolated = {...payload, legacyStates: [], missingProcessors: []}
    expect(parse(isolated).parameters?.map((p) => p.source?.fulcrumId)).toEqual(['fb', 'fa'])
    const ambiguous = {
        ...payload.configurationSnapshot,
        fulcrums: [...fulcrums, {id: 'fc', blockId: 'a', pointNo: 3, order: 3}],
    }
    expect(
        parse({...isolated, configurationSnapshot: ambiguous}).parameters?.[0]?.source?.fulcrumId,
    ).toBeUndefined()
    expect(
        parse({...isolated, configurationSnapshot: undefined}).parameters?.[0]?.source?.fulcrumId,
    ).toBeUndefined()
})

test('не выбирает владельца по имени, если в снимке нет ссылки на блок', () => {
    const config = payload.configurationSnapshot
    const result = parse({
        ...payload,
        configurationSnapshot: {
            ...config,
            diagnosticStates: config.diagnosticStates.filter((s) => s.id !== 'cross'),
        },
    })
    expect(result.partial).toBe(true)
    expect(result.blocks.at(-1)).toMatchObject({name: 'Блок не указан', defects: [{name: 'Связь'}]})
})

test('показывает опору без виброскорости, даже если её уже нет в текущей схеме', () => {
    const run = {...parse(payload), vibrations: []}
    render(<FulcrumVibrationValues runs={[run]} fulcrums={[1]} />)
    expect(screen.getAllByText(/^Опора /).map((el) => el.textContent)).toEqual([
        'Опора 3',
        'Опора 1',
    ])
})

test('сравнивает виброскорость одной опоры после обмена номерами, если оба снимка содержат ID', () => {
    const current = parse(payload).fulcrums!
    const earlier = '2026-12-25T00:00:00Z'
    const legacy = '2026-12-24T00:00:00Z'
    const values = [
        {fulcrumNumber: 1, direction: 'В' as const, value: 2},
        {fulcrumNumber: 3, direction: 'В' as const, value: 6},
    ]
    render(
        <FulcrumVibrationValues
            runs={[
                {date, fulcrums: current, vibrations: []},
                {
                    date: earlier,
                    fulcrums: current.map((f) => ({...f, pointNo: f.pointNo === 1 ? 3 : 1})),
                    vibrations: values,
                },
                {date: legacy, vibrations: values},
            ]}
            fulcrums={[1, 3]}
            maximums={{1: 10, 3: 10}}
        />,
    )
    expect(screen.getByLabelText(`Опора 3, В, ${earlier}: 2.00`)).toBeVisible()
    expect(screen.getByTestId(`Столбик: опора 3, В, ${earlier}`)).toHaveStyle({height: '20%'})
    expect(screen.getByLabelText(`Опора 1, В, ${earlier}: 6.00`)).toBeVisible()
    expect(screen.getByLabelText(`Опора 3, В, ${legacy}: 6.00`)).toBeVisible()
})

test('при новом замере без диагноза сохраняет порядок и перенумерацию последнего снимка', () => {
    const current = parse(payload).fulcrums!
    const earlier = '2026-12-25T00:00:00Z'
    render(
        <FulcrumVibrationValues
            runs={[
                {date: '2026-12-27T00:00:00Z', vibrations: []},
                {date, fulcrums: current, vibrations: []},
                {
                    date: earlier,
                    fulcrums: current.map((f) => ({...f, pointNo: f.pointNo === 1 ? 3 : 1})),
                    vibrations: [{fulcrumNumber: 1, direction: 'В', value: 2}],
                },
            ]}
            fulcrums={[1, 3]}
        />,
    )
    expect(screen.getAllByText(/^Опора /).map((el) => el.textContent)).toEqual([
        'Опора 3',
        'Опора 1',
    ])
    expect(screen.getByLabelText('Опора 3, В, ' + earlier + ': 2.00')).toBeVisible()
})

test('оставляет архивную опору со свободным номером и не смешивает две разные опоры под одним номером', () => {
    const earlier = '2026-12-25T00:00:00Z'
    const current = parse(payload).fulcrums!
    const previous = [
        {id: 'old1', blockId: 'a', pointNo: 1, order: 1},
        {id: 'old2', blockId: 'a', pointNo: 2, order: 2},
    ]
    render(
        <FulcrumVibrationValues
            runs={[
                {date, fulcrums: current, vibrations: []},
                {
                    date: earlier,
                    fulcrums: previous,
                    vibrations: [
                        {fulcrumNumber: 1, direction: 'В', value: 11},
                        {fulcrumNumber: 2, direction: 'В', value: 22},
                    ],
                },
            ]}
            fulcrums={[1, 3]}
        />,
    )
    expect(screen.getByLabelText(`Опора 2, В, ${earlier}: 22.00`)).toBeVisible()
    expect(screen.getByLabelText(`Опора 1, В, ${earlier}: нет данных`)).toBeVisible()
})

test.each([false, true])(
    'не приписывает значение двум опорам с одним номером, обратный порядок %s',
    (reverse) => {
        const earlier = '2026-12-25T00:00:00Z'
        const ambiguous = fulcrums.map((f) => ({...f, pointNo: 2}))
        render(
            <FulcrumVibrationValues
                runs={[
                    {date, fulcrums, vibrations: []},
                    {
                        date: earlier,
                        fulcrums: reverse ? ambiguous.reverse() : ambiguous,
                        vibrations: [{fulcrumNumber: 2, direction: 'В', value: 7}],
                    },
                ]}
                fulcrums={[1, 3]}
                maximums={{1: 10, 3: 10}}
            />,
        )
        expect(screen.queryByText('7.00')).toBeNull()
        expect(screen.queryByTestId(/^Столбик/)).toBeNull()
    },
)

test('при конфликте номеров в свежем снимке не объединяет две опоры под одним номером', () => {
    const earlier = '2026-12-25T00:00:00Z'
    render(
        <FulcrumVibrationValues
            runs={[
                {
                    date,
                    fulcrums: fulcrums.map((f) => ({...f, pointNo: 1})),
                    vibrations: [{fulcrumNumber: 1, direction: 'В', value: 7}],
                },
                {
                    date: earlier,
                    fulcrums,
                    vibrations: [{fulcrumNumber: 3, direction: 'В', value: 8}],
                },
            ]}
            fulcrums={[1]}
        />,
    )
    expect(screen.getByLabelText('Опора 1, В, ' + date + ': нет данных')).toBeVisible()
    expect(screen.getByLabelText('Опора 1, В, ' + earlier + ': нет данных')).toBeVisible()
})

test('старый номер перенумерованной опоры остаётся свободным для другой архивной опоры', () => {
    const earlier = '2026-12-24T00:00:00Z'
    const point = {id: 'a', blockId: 'block', pointNo: 2, order: 1}
    render(
        <FulcrumVibrationValues
            runs={[
                {date, fulcrums: [{...point, pointNo: 1}]},
                {date: '2026-12-25T00:00:00Z', fulcrums: [point]},
                {
                    date: earlier,
                    fulcrums: [{...point, id: 'b'}],
                    vibrations: [{fulcrumNumber: 2, direction: 'Г', value: 5}],
                },
            ]}
            fulcrums={[1]}
        />,
    )
    expect(screen.getByLabelText('Опора 2, Г, ' + earlier + ': 5.00')).toBeVisible()
})
