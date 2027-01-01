import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {diagnosisRepository, parseDiagnosisHistory} from './diagnosis-repository'

const date = '2026-11-26T12:08:39Z'
const configurationSnapshot = {
    blocks: [
        {id: 'a', name: 'Насос', order: 2},
        {id: 'b', name: 'Двигатель', order: 1},
    ],
    fulcrums: [
        {id: 'f1', blockId: 'a', pointNo: 1, order: 1},
        {id: 'f2', blockId: 'b', pointNo: 2, order: 3},
        {id: 'f3', blockId: 'b', pointNo: 3, order: 2},
        {id: 'fake', blockId: 'b', pointNo: 1000, order: 4},
    ],
    diagnosticStates: [],
}
const payload = {
    configurationSnapshot,
    states: [],
    legacyStates: [],
    legacyDiagnosisArchiveStates: [],
}
const parse = (data: object) =>
    parseDiagnosisHistory([{uid: 2, date, technical: {resultPayload: {...payload, ...data}}}], 2)!
const titles = (data: object) => parse(data).information?.map((row) => row.title)
const unknownReason = 'Для части параметров причина не сохранена'
const measurement = {blockId: 'a', fulcrumId: 'f1', code: 'axialSpectrum'}
const summary = {complete: true, items: [measurement]}

afterEach(() => {
    vi.restoreAllMocks()
})

test('по снимку каждого блока сначала идут опоры, затем сам блок. Причины объединяются один раз', () => {
    const items = [
        measurement,
        {...measurement, code: 'verticalSpectrum'},
        {...measurement, code: 'envelopeSpectrum'},
        measurement,
        {blockId: 'b', code: 'requiredFulcrum', requiredPointNo: 7},
        {blockId: 'b', code: 'gear'},
        {blockId: 'b', fulcrumId: 'fake', code: 'horizontalSpectrum'},
        {blockId: 'b', fulcrumId: 'f2', code: 'rollingBearing'},
        {blockId: 'b', fulcrumId: 'f3', code: 'phaseOffset'},
        {blockId: 'b', fulcrumId: 'f3', code: 'phaseSignal'},
    ]
    expect(titles({missingSummary: {complete: true, items}})).toEqual([
        'Для опоры 3 не найден сигнал фазоотметчика, не задано смещение от маркера фазоотметчика',
        'Для опоры 2 не задан подшипник качения',
        'В блоке «Двигатель» не найдена опора 7, не задано зубчатое зацепление',
        'Для опоры 1 не хватает осевого и вертикального спектров и спектра огибающей',
    ])
})

test('частичная сводка, незнакомый код и чужая опора не мешают прочитать подтверждённые причины', () => {
    for (const missingSummary of [
        {...summary, complete: false},
        {...summary, items: [measurement, {...measurement, blockId: 'b'}]},
        {...summary, items: [measurement, {...measurement, code: 'future'}]},
        {...summary, items: [measurement, null]},
    ])
        expect(titles({missingSummary})).toEqual([
            'Для опоры 1 не хватает осевого спектра',
            unknownReason,
        ])
})

test('общий отбор по двум направлениям не добавляет отдельные вертикальный и горизонтальный спектры', () => {
    const items = [measurement, {...measurement, code: 'verticalOrHorizontalSpectrum'}]
    expect(titles({missingSummary: {complete: true, items}})).toEqual([
        'Для опоры 1 не хватает осевого спектра',
    ])
})

test('ручной ввод и неопределённая позиция маршрута не означают отсутствие спектра', () => {
    const items = ['manual', 'unresolved'].map((code) => ({...measurement, code}))
    expect(titles({missingSummary: {complete: true, items}})).toEqual([
        'Для опоры 1 требуется ручной ввод, источник данных не определён',
    ])
})

test('отключённые состояния и сводка указывают на одно отсутствие правила в блоке', () => {
    const items = [
        {blockId: 'a', code: 'rule'},
        {blockId: 'a', code: 'sleeve'},
        {...measurement, code: 'slidingBearing'},
        {...measurement, code: 'diagnosticParameter'},
        {blockId: 'b', code: 'wheel'},
        {blockId: 'b', code: 'belt'},
    ]
    expect(
        titles({
            missingSummary: {complete: true, items},
            missingProcessors: [
                {id: 'd', order: 2, name: 'Износ', blockId: 'a', blockName: 'Насос'},
            ],
        }),
    ).toEqual([
        'В блоке «Двигатель» не задано рабочее колесо, не задана ременная передача',
        'Для опоры 1 не задан подшипник скольжения, не найден диагностический параметр',
        'В блоке «Насос» из-за отсутствия правила отключено состояние «Износ»',
        'В блоке «Насос» не задана муфта',
    ])
})

test('причина привязана к параметру и не меняет ИЛИ, уставки, оценку или справку', () => {
    const state = {
        diagnosisParameterId: 7,
        routeItemId: 81,
        locatorFulcrumNo: 1,
        status: 'MissingData',
        inputKind: 'Spectrum',
        comment: 'направление V не найдено',
        legacyCalculationInfo: 'Справка из расчёта',
        effectiveLimits: {loLimit: 2, hiLimit: 8},
    }
    const active = {isEnabled: true, parameterRuntimeEnabled: true, parameterUseCount: 1}
    const locators = [
        {...active, isDefined: true},
        {
            ...active,
            isDefined: false,
            diagnosisParameterId: 7,
            selectedRouteItemId: 81,
            selectedFulcrumNo: 1,
            diagnosisParameterName: 'Параметр',
        },
    ]
    const legacyStates = [
        {
            diagnosisStateId: 2,
            diagnosisStateName: 'Дефект',
            strength: 3,
            probability: 87,
            associations: [{relation: 'or', locators}],
        },
    ]
    const data = (id: number, code = measurement.code) =>
        parse({
            states: [state],
            legacyStates,
            missingSummary: {complete: true, items: [{...measurement, code, parameterIds: [id]}]},
        }).blocks[0]!.defects[0]!
    const selected = data(7)
    expect(selected).toMatchObject({
        hasEnoughData: true,
        probability: 87,
        strength: 3,
        parameters: [{info: 'Справка из расчёта', value: null, low: 2, high: 8}],
    })
    expect(selected.missingData?.[0]).toContain('не хватает осевого спектра')
    expect(data(7, 'verticalOrHorizontalSpectrum').missingData?.[0]).toContain(
        'вертикальном или горизонтальном направлении',
    )
    expect(data(8).missingData?.[0]).toContain('Причина не указана')
    const items = [{blockId: 'b', code: 'wheel', parameterIds: [7]}]
    const foreign = parse({states: [state], legacyStates, missingSummary: {complete: true, items}})
    expect(foreign.blocks[0]!.defects[0]!.missingData?.[0]).toContain('Причина не указана')
    const old = {
        legacyStates: [
            {...legacyStates[0], associations: [{relation: 'or', locators: locators.slice(1)}]},
        ],
        legacyDiagnosisArchiveStates: [{diagnosisStateId: 2}],
    }
    expect(titles(old)).toEqual([unknownReason])
    expect(titles({...old, missingSummary: {complete: true, items: []}})).toEqual([])
    locators[1]!.isEnabled = false
    expect(titles(old)).toEqual([])
})

test('если счётчик старого результата больше числа сохранённых строк, причина неизвестна', () => {
    const states = [{status: 'Calculated', value: 1}]
    for (const key of [
        'stateMissingCount',
        'stateManualCount',
        'stateUnsupportedCount',
        'stateUnresolvedCount',
    ])
        expect(titles({states, summary: {[key]: 1}})).toEqual([unknownReason])
})

test('неполная сводка сохраняет доказанные причины незаполненных строк и точный вид ограничения', () => {
    const states = [
        {
            diagnosisParameterId: 1,
            locatorFulcrumNo: 1,
            status: 1,
            missingReasonCode: 'LEGACY_REQUIRED_AXIAL_SPECTRUM_MISSING',
        },
        {diagnosisParameterId: 2, locatorFulcrumNo: 2, status: 'Unsupported'},
    ]
    const items = [{blockId: 'b', fulcrumId: 'f2', code: 'unsupportedFormula', parameterIds: [2]}]
    expect(titles({states, missingSummary: {complete: false, items}})).toEqual([
        'Для опоры 2 формула расчёта не поддерживается',
        'Для опоры 1 не хватает осевого спектра',
        unknownReason,
    ])
})

test('в старой записи учитываются только явные коды и статусы. Название, адрес и комментарий не задают причину', () => {
    const misleading = {
        locatorFulcrumNo: 1,
        processorName: 'В.Виброскорость',
        tagAddr: 'pt=2;dir=Vertical',
        comment: 'направление V не найдено',
        inputKind: 'Spectrum',
    }
    const states = [
        {...misleading, status: 'MissingData'},
        {...misleading, status: 1, missingReasonCode: 'LEGACY_REQUIRED_AXIAL_SPECTRUM_MISSING'},
        {status: 'MissingData', locatorFulcrumNo: 2, missingReasonCode: 'LEGACY_EXCESS_UNDEFINED'},
        {status: 3, locatorFulcrumNo: 3},
        {status: 0, missingReasonCode: 'LEGACY_EXCESS_UNDEFINED'},
    ]
    expect(titles({states})).toEqual([
        'Для опоры 3 расчёт не поддерживается',
        'Для опоры 2 не удалось определить отношение значений параметров',
        'Для опоры 1 не хватает осевого спектра',
        unknownReason,
    ])
    expect(titles({states: undefined, summary: {stateMissingCount: 1}})).toEqual([unknownReason])
    expect(titles({states: [states[1]], summary: {stateMissingCount: 2}})).toEqual([
        'Для опоры 1 не хватает осевого спектра',
        unknownReason,
    ])
    expect(titles({states: [{status: 'Calculated', value: null}]})).toEqual([])
})

test('резервное чтение и разные ID за одно время используют собственный снимок', async () => {
    const request = vi.spyOn(diezApi, 'request')
    const first = {...payload, missingSummary: summary}
    const next = {
        ...first,
        configurationSnapshot: {
            ...configurationSnapshot,
            fulcrums: [{id: 'f1', blockId: 'a', pointNo: 4, order: 1}],
        },
    }
    request.mockRejectedValueOnce(new Error('компактный ответ недоступен'))
    request.mockImplementationOnce(async (_, read) =>
        read([{uid: 2, date, technical: {resultPayload: first}}]),
    )
    request.mockImplementation(async (_, read) =>
        read([
            {id: 10, uid: 3, ts: date, result_payload: first},
            {id: 9, uid: 2, ts: date, result_payload: first},
            {id: 10, uid: 2, ts: date, result_payload: JSON.stringify(next)},
        ]),
    )
    const latest = await diagnosisRepository.getLatest(2)
    const result = await diagnosisRepository.getById(2, {date, id: 10})
    expect(result.information?.[0]?.title).toBe('Для опоры 4 не хватает осевого спектра')
    expect(latest?.information?.[0]?.title).toBe('Для опоры 1 не хватает осевого спектра')
    expect((await diagnosisRepository.getById(2, {date, id: 9})).information).toEqual(
        latest?.information,
    )
})
