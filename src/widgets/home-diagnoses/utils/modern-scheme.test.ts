import {expect, test} from 'vitest'

import {loadAggregateScheme, parseAggregateConfiguration} from '@/entities/aggregate'
import {diagnosisGroups} from '@/entities/diagnosis'
import {parseParameterTargets} from '@/entities/diagnosis/api/diagnosis-targets-repository'
import {diagnosisSchemeMarkers} from '@/entities/diagnosis/utils/diagnosis-scheme'
import {
    isModernDiagnosis,
    resolveDiagnosisTargets,
    resolveParameterTargets,
} from '@/entities/diagnosis/utils/diagnosis-targets'

import {blockSpeedScale} from './fulcrum-vibration'
import {parametersForSelection} from './utils'

test('при совпадении номеров опор не привязывает спектры и старые параметры к первой опоре', async () => {
    const scheme = await loadAggregateScheme(
        12,
        [
            {
                id: 12,
                name: 'Агрегат',
                deleted_at: null,
                blocks: [],
                shafts: [],
                transmissions: [],
                fulcrums: [
                    {id: 'a', number: 5},
                    {id: 'b', number: 5},
                    {id: 'c', number: 2},
                ],
            },
        ],
        {functional: '', cinematic: ''},
    )
    expect(scheme.fulcrums.map((point) => point.id)).toEqual(['c'])
    const numbered = {name: 'ДП', value: null, low: null, high: null}
    const tied = {
        ...numbered,
        source: {fulcrumId: 'b', pointNo: 5, processorName: 'ДП', targetNo: 0},
    }
    expect(
        parametersForSelection([numbered, tied], {all: true, target: {kind: 'fulcrum', id: 'b'}}),
    ).toEqual([tied])
})

test('Одинаковые вхождения физического параметра отображаются один раз без потери разных значений', () => {
    const source = {
        processorName: 'В.Виброскорость',
        pointNo: 1,
        targetNo: 0,
        fulcrumId: 'f',
        referenceParameterId: 447,
    }
    const target = {kind: 'fulcrum' as const, id: 'f'}
    const param = {
        name: 'В.Виброскорость 1-1',
        source,
        value: 128.65,
        low: 0,
        high: 6.39,
        schemeTarget: target,
    }
    const other = {...param, value: 121}
    const active = {...param, enabled: true}
    const rows = [param, {...param, enabled: null}, active, other]
    for (const all of [true, false]) {
        expect(parametersForSelection(rows, {all, target})).toEqual([active, other])
    }
})

const row = {
    id: 8,
    name: 'ДВ-8',
    deleted_at: null,
    blocks: [{id: 'b', maxSpeed: 7.1}],
    shafts: [{id: 's', transmission: 't'}],
    transmissions: [{id: 't', type: 'sleeve', slave: 's'}],
    fulcrums: [{id: 'f', block: 'b', shaft: 's', number: 2}],
    bearings: [{id: 'bear', kind: 'slide', fulcrum: 'f'}],
}
const unit = parseAggregateConfiguration([row], 8)
const defect = {
    id: 'ds',
    name: 'ДС',
    fulcrumIds: ['f'],
    parameters: [],
    probability: 90,
    strength: 4,
    source: {offset: -1000000, stateName: 'ДС', processorName: 'Дефект', referenceStateId: 23},
}
const blocks = [{id: 'b', name: 'Блок', defects: [defect]}]
const graph = (targetClassId: number) => ({
    states: [{sourceId: 23, targetClassId, targetNumber: 0}],
})
const snapshot = [{id: 'f', order: 1, pointNo: 1, blockId: 'b'}]

test('Формат без DAT1 определяется только при наличии однородных смещений снимка', () => {
    const archived = {...defect, source: {...defect.source, offset: 100}}
    expect(isModernDiagnosis(blocks)).toBe(true)
    expect(isModernDiagnosis([{name: 'Блок', defects: [archived]}])).toBe(false)
    expect(isModernDiagnosis([{name: 'Блок', defects: [archived, defect]}])).toBe(false)
    expect(isModernDiagnosis([{name: 'Блок', defects: [{...defect, source: undefined}]}])).toBe(
        false,
    )
})

test('Ненулевой номер из снимка ДС имеет приоритет над номером цели правила', () => {
    const wheels = parseAggregateConfiguration(
        [
            {
                ...row,
                supplements: ['first', 'second'].map((id, rawTargetNo) => ({
                    id,
                    rawTargetNo,
                    shaft: 's',
                    type: 'wheel',
                })),
            },
        ],
        8,
    )
    for (const targetNumber of [1, 0, undefined]) {
        const groups = diagnosisGroups(
            {
                blocks: [{id: 'b', name: 'Блок', order: 1}],
                fulcrums: snapshot,
                diagnosticStates: [
                    {
                        id: 'ds',
                        blockId: 'b',
                        order: 1,
                        fulcrumIds: ['f'],
                        configuredStateOffset: defect.source.offset,
                        targetNumber,
                    },
                ],
            },
            [],
        )
        const {identity} = groups.defectAt(defect.source.offset, null)
        const input = [{name: 'Блок', defects: [{...defect, ...identity}]}]
        const rule = graph(159)
        rule.states[0]!.targetNumber = targetNumber === 1 ? 0 : 1
        expect(
            resolveDiagnosisTargets(input, undefined, rule, wheels)[0]!.defects[0]!.schemeTarget,
        ).toEqual({kind: 'supplement', id: 'second'})
    }
})

test('Для шкалы берётся предел блока по ID опоры, даже после перенумерации', () => {
    expect(blockSpeedScale([row], 8, snapshot)).toEqual({1: 7.1})
    expect(blockSpeedScale([row], 8, [{...snapshot[0]!, id: 'old'}])).toEqual({})
    expect(
        blockSpeedScale([{...row, blocks: [...row.blocks, ...row.blocks]}], 8, snapshot),
    ).toEqual({})
    expect(blockSpeedScale([row], 8, [...snapshot, ...snapshot])).toEqual({})
    expect(blockSpeedScale([row], 8, undefined)).toEqual({})
})

test('Класс цели выбирается из правила, опора из снимка по ID без старой таблицы смещений', () => {
    const target = (id: number) =>
        resolveDiagnosisTargets(blocks, undefined, graph(id), unit)[0]!.defects[0]!.schemeTarget
    expect(target(157)).toEqual({kind: 'fulcrum', id: 'f'})
    expect(target(156)).toBeUndefined()
    expect(target(168)).toEqual({kind: 'shaft', id: 's'})
    expect(target(164)).toEqual({kind: 'transmission', id: 't'})
    expect(
        resolveDiagnosisTargets(blocks, undefined, graph(167), {...unit, fulcrums: []})[0]!
            .defects[0]!.schemeTarget,
    ).toBeUndefined()
})

test('Параметры опоры и подшипника принадлежат разным целям', () => {
    const parameter = {
        name: 'А',
        source: {processorName: 'А', pointNo: 1, targetNo: 0, fulcrumId: 'f'},
        value: 1,
        low: 0,
        high: 2,
    }
    const target = (entry: number) =>
        resolveParameterTargets([parameter], undefined, [{name: 'А', entry}], unit)[0]!
    expect(target(3).schemeTarget).toEqual({kind: 'fulcrum', id: 'f'})
    expect(target(2).schemeTarget).toBeUndefined()
    expect(target(2).targetUnresolved).toBe(false)
    expect(target(12).targetUnresolved).toBe(false)
    expect(target(12).schemeTarget).toBeUndefined()
})

test('Для сравнения с именем процессора используем исходное имя до экранирования разделителя', () => {
    expect(
        parseParameterTargets({
            items: [
                {
                    name: 'В.Виброскорость／2',
                    details: {targetEntryNumber: 3, sourceName: 'В.Виброскорость/2'},
                },
            ],
        }),
    ).toEqual([{name: 'В.Виброскорость/2', entry: 3}])
})

test('Нет предупреждения о позиции значка, который не подлежит выводу', () => {
    const weak = [
        {
            name: 'Блок',
            defects: [{...defect, probabilityLevel: 1 as const, strengthLevel: 2 as const}],
        },
    ]
    expect(
        diagnosisSchemeMarkers([], weak, 'functional', {width: 10, height: 10}).missingTargets,
    ).toBe(0)
})
