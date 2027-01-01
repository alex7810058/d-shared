import {expect, test} from 'vitest'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {appendItem} from '../utils/draft-add-item'
import {patchItem} from '../utils/draft-patch-item'
import {removeBlock} from '../utils/draft-remove-block'
import {removeItem} from '../utils/draft-remove-item'
import {prepareDraft, transmissionParameterWarning} from '../utils/draft-validation'
import {restoreFulcrumNumbers} from '../utils/fulcrum-numbering'
import {shaftCardOptions} from '../utils/shaft-card'
import {itemBlock} from '../utils/utils'

test('восстановление пропущенного номера сохраняет имеющийся номер опоры', () => {
    const unit = {
        id: 12,
        deleted_at: null,
        name: 'Насос',
        blocks: [{id: 'b', first_fulcrum: '1'}],
        shafts: [{id: 's', block: 'b'}],
        fulcrums: [
            {id: 'f1', shaft: 's', number: '8', name: 'Опора 8'},
            {id: 'f2', shaft: 's'},
        ],
        transmissions: [],
    }
    const result = restoreFulcrumNumbers(unit)
    expect(result.fulcrums[0]).toMatchObject({number: '8', name: 'Опора 8'})
    expect(result.fulcrums[1]?.number).not.toBe('8')
})

const base: AggregateDraft = {
    id: 12,
    deleted_at: null,
    name: 'Насос',
    blocks: [{id: 'b', name: 'Блок', first_shaft: '1', first_fulcrum: '1'}],
    shafts: [
        {id: 'sh1', block: 'b', name: 'Вал 1', number: '1'},
        {id: 'sh2', block: 'b', name: 'Вал 2', number: '2'},
    ],
    fulcrums: [],
    transmissions: [],
}

test('запись чувствительности синхронизирует только изменённые оси Ref и отличает пустое поле от нуля', () => {
    const point = {
        id: 'f',
        shaft: 'sh1',
        verticalSensitivity: '1.25',
        vSensibility: 0,
        hSensibility: 2.5,
        aSensibility: 3.75,
    }
    const original = {...base, fulcrums: [point]}
    const save = (key: string, value: string) =>
        prepareDraft(original, patchItem(original, 'fulcrums', 'f', key, value)).fulcrums[0]
    expect(save('verticalSensitivity', '4.125')).toEqual({
        ...point,
        verticalSensitivity: '4.125',
        vSensibility: 4.125,
    })
    expect(save('axialSensitivity', '')).toEqual({...point, aSensibility: ''})
    expect(save('axialSensitivity', '0')).toEqual({...point, aSensibility: 0})
    expect(save('horizontalSensitivity', '1,75')).toEqual({...point, hSensibility: 1.75})
})

test('блок опоры определяется по валу при устаревшем поле block', () => {
    expect(itemBlock(base, {id: 'f', block: 'old', shaft: {id: 'sh1'}})).toBe('b')
})

test('восстанавливает номера из маркера без перенумерации', () => {
    const unit = {
        ...base,
        shafts: [...base.shafts, {id: '__fp__', _fulcrum_placements: {f: {number: 8}}}],
        fulcrums: [{id: 'f', shaft: 'sh1'}],
    }
    expect(restoreFulcrumNumbers(unit).fulcrums[0]?.number).toBe(8)
    expect(unit.fulcrums[0]).not.toHaveProperty('number')
})

test('при оставшемся пропуске сохраняет номера и восстанавливает недостающие по блокам', () => {
    const unit = {
        ...base,
        blocks: [...base.blocks, {id: 'c', name: 'Второй', first_fulcrum: '7'}],
        shafts: [...base.shafts, {id: 'sh3', block: 'c'}],
        fulcrums: [
            {id: 'f1', shaft: 'sh1', number: '12', name: 'Опора 12'},
            {id: 'f2', shaft: {id: 'sh1'}, name: 'Своя'},
            {id: 'f3', shaft: 'sh3'},
        ],
    }
    expect(restoreFulcrumNumbers(unit).fulcrums).toMatchObject([
        {number: '12', name: 'Опора 12'},
        {number: '2', name: 'Своя'},
        {number: '7'},
    ])
})

test('прямое отношение формирует название по типу передачи', () => {
    const unit = {
        ...base,
        transmissions: [{id: 't', type: 'gear', transmissionRatio: 'direct', ratio: '1'}],
    }
    const changed = patchItem(unit, 'transmissions', 't', 'ratio', '2.5')
    expect(changed.transmissions[0]).toMatchObject({ratio: '2.5', name: 'ЗП R=2.5'})
    expect(patchItem(changed, 'transmissions', 't', 'type', 'belt').transmissions[0]).toMatchObject(
        {name: 'РП R=2.5'},
    )
})

test('объектный режим отношения проверяется и рассчитывается как строковый', () => {
    const draft = {
        ...base,
        transmissions: [
            {
                id: 't',
                name: 'Передача',
                block: 'b',
                type: 'gear',
                transmissionRatio: {value: 'by_teeth', label: 'Зубья'},
                drivingElement: '10',
                drivenElement: '4',
                ratio: '',
            },
        ],
    }
    expect(prepareDraft(base, draft).transmissions[0]).toMatchObject({
        ratio: '2.5',
        transmissionRatio: 'by_teeth',
    })
    const incomplete = {...draft.transmissions[0]!, drivenElement: '0', ratio: '2.5'}
    expect(
        prepareDraft(base, {...draft, transmissions: [incomplete]}).transmissions[0],
    ).toMatchObject({drivenElement: '0', ratio: ''})
})

test('цикл валов не блокирует подготовку черновика', () => {
    const draft = {
        ...base,
        shafts: [
            {...base.shafts[0]!, drivingShaft: 'sh2', transmission: 't1'},
            {...base.shafts[1]!, drivingShaft: 'sh1', transmission: 't2'},
        ],
        transmissions: [
            {id: 't1', name: 'Передача 1', block: 'b', ratio: '1'},
            {id: 't2', name: 'Передача 2', block: 'b', ratio: '1'},
        ],
    }
    expect(prepareDraft(base, draft).shafts).toHaveLength(2)
})

test('вычисляет отношение и обратные ссылки, сохраняя неизвестные поля', () => {
    const draft = {
        ...base,
        shafts: [base.shafts[0]!, {...base.shafts[1]!, drivingShaft: 'sh1', transmission: 't'}],
        transmissions: [
            {
                id: 't',
                name: 'Передача',
                block: 'b',
                type: 'gear',
                ratio: '',
                transmissionRatio: 'by_teeth',
                drivingElement: '10',
                drivenElement: '4',
                custom: {keep: 42},
            },
        ],
    }
    expect(prepareDraft(base, draft).transmissions[0]).toMatchObject({
        ratio: '2.5',
        master: 'sh1',
        slave: 'sh2',
        custom: {keep: 42},
    })
    expect(draft.transmissions[0]?.ratio).toBe('')
})

test.each(['gear', 'belt'])('проверяет нулевые параметры и прямое отношение %s', (type) => {
    const t = {
        id: 't',
        block: 'b',
        name: 'Передача',
        type,
        transmissionRatio: 'by_teeth',
        drivingElement: '0',
        drivenElement: '40',
        ratio: '',
    }
    expect(transmissionParameterWarning(t)).toContain('нулю')
    for (const ratio of ['', '0']) {
        const direct = {...t, transmissionRatio: 'direct', ratio}
        expect(transmissionParameterWarning(direct)).toContain('ненулевое передаточное отношение')
        expect(
            prepareDraft(base, {...base, transmissions: [direct]}).transmissions[0],
        ).toMatchObject({ratio})
    }
})

test('сохранение пересчитывает старое округление и устаревший коэффициент муфты', () => {
    const pair = {
        id: 't',
        block: 'b',
        name: 'Пара',
        type: 'gear',
        transmissionRatio: 'by_teeth',
        drivingElement: '1',
        drivenElement: '3000',
        ratio: '0.000',
    }
    const unit = {
        ...base,
        transmissions: [
            pair,
            {...pair, id: 'm', type: 'sleeve', transmissionRatio: 'direct', ratio: '0.5'},
        ],
    }
    expect(prepareDraft(unit, unit).transmissions).toMatchObject([
        {ratio: String(1 / 3000)},
        {transmissionRatio: 'by_teeth', ratio: '1'},
    ])
    expect(unit.transmissions[0]?.ratio).toBe('0.000')
})

test('передача принадлежит блоку ведомого вала, ведущий может быть из другого блока', () => {
    const unit = {
        ...base,
        blocks: [...base.blocks, {...base.blocks[0]!, id: 'b2'}],
        shafts: [base.shafts[0]!, {...base.shafts[1]!, block: 'b2'}],
        transmissions: ['b', 'b2'].map((block) => ({
            id: 't-' + block,
            block,
            name: block,
            ratio: '1',
        })),
    }
    const driven = unit.shafts[1]!
    const options = shaftCardOptions(unit, driven)
    expect(options.shafts.map((o) => o.value)).toContain('sh1')
    expect(options.transmissions.map((o) => o.value)).toEqual(['', 't-b2'])
    const link = (transmission: string) => ({
        ...unit,
        shafts: [unit.shafts[0]!, {...driven, drivingShaft: 'sh1', transmission}],
    })
    expect(prepareDraft(unit, link('t-b')).shafts[1]?.transmission).toBe('t-b')
    expect(prepareDraft(unit, link('t-b2')).transmissions[1]).toMatchObject({
        master: 'sh1',
        slave: 'sh2',
    })
})

test('отвязка передачи в черновике позволяет удалить вал до общего сохранения', () => {
    const unit = {
        ...base,
        shafts: [base.shafts[0]!, {...base.shafts[1]!, drivingShaft: 'sh1', transmission: 't'}],
        transmissions: [{id: 't', master: 'sh1', slave: 'sh2'}],
    }
    const detached = patchItem(
        patchItem(unit, 'shafts', 'sh2', 'drivingShaft', null),
        'shafts',
        'sh2',
        'transmission',
        null,
    )
    expect(removeItem(detached, 'shafts', 'sh2').shafts).toHaveLength(1)
    expect(detached.transmissions[0]).toMatchObject({master: '', slave: ''})
})

test('удаление последней опоры не назначает блок старому дефекту', () => {
    const draft = {
        ...base,
        fulcrums: [{id: 'f1', shaft: 'sh1'}],
        possible_defects: [{id: 'd1', fulcrumIds: ['f1'], diag_state_id: 10}],
    }
    const next = removeItem(draft, 'fulcrums', 'f1')
    expect(next.fulcrums).toEqual([])
    expect(next.possible_defects).toEqual([{id: 'd1', fulcrumIds: [], diag_state_id: 10}])
})

test('удаление блока снимает ссылки на его опоры с дефектов других блоков', () => {
    const unit = {
        ...base,
        blocks: [...base.blocks, {id: 'other'}],
        fulcrums: [
            {id: 'f', block: 'b'},
            {id: 'g', block: 'other'},
        ],
        possible_defects: [
            {id: 'owned', block: 'b', fulcrumIds: ['f']},
            {id: 'external', block: 'other', fulcrumIds: ['f', 'g'], shaft: 'sh1'},
        ],
    }
    const result = removeBlock(unit, 'b')
    expect(result.blocks).toEqual([{id: 'other', first_shaft: '1', first_fulcrum: '1'}])
    expect(result.possible_defects).toEqual([
        {id: 'external', block: 'other', fulcrumIds: ['g'], shaft: 'sh1'},
    ])
})

test('удаление блока снимает с оставшегося вала связь с затронутой передачей', () => {
    const unit = {
        ...base,
        blocks: [...base.blocks, {id: 'other'}],
        shafts: [...base.shafts, {id: 's3', block: 'other', number: '3', transmission: 't'}],
        transmissions: [{id: 't', block: 'other', master: 'sh2', slave: 's3'}],
    }
    const result = removeBlock(unit, 'b')
    expect(result.shafts.find((shaft) => shaft.id === 's3')?.transmission).toBeNull()
    expect(result.transmissions[0]).toMatchObject({master: '', slave: ''})
})

test('удаление задающего вала допускает сохранение конфигурации', () => {
    const unit = {
        ...base,
        shafts: [...base.shafts, {id: '__fp__', _dies_aggregate_properties_v1: {masterShaftNo: 2}}],
    }
    const draft = removeItem(unit, 'shafts', 'sh2')
    expect(prepareDraft(unit, draft).shafts.some((shaft) => shaft.id === 'sh2')).toBe(false)
})

test('при удалении блока сохраняется старый дефект без явного владельца', () => {
    const unit = {
        ...base,
        blocks: [...base.blocks, {id: 'other'}],
        fulcrums: [{id: 'f', block: 'b'}],
        possible_defects: [{id: 'old', name: 'Старый дефект', fulcrumIds: ['f']}],
    }
    const result = removeBlock(unit, 'b')
    expect(result.possible_defects).toEqual([{id: 'old', name: 'Старый дефект', fulcrumIds: []}])
})

test('удаление вала из середины сохраняет номера, новый вал получает следующий свободный номер блока', () => {
    const unit = {...base, shafts: [...base.shafts, {id: 'sh3', block: 'b', number: '3'}]}
    const removed = removeItem(unit, 'shafts', 'sh2')
    expect(removed.shafts.map((shaft) => shaft.number)).toEqual(['1', '3'])
    const draft = appendItem(removed, 'shafts', 'b', unit.shafts)
    expect(prepareDraft(unit, draft).shafts.map((shaft) => shaft.number)).toEqual(['1', '3', '4'])
})

test('удаление вала снимает связи, сохраняя текстовые совпадения с его ID', () => {
    const saved = {
        ...base,
        blocks: [...base.blocks, {id: 'other', name: 'Блок 2'}],
        shafts: [
            base.shafts[0]!,
            {...base.shafts[1]!, drivingShaft: 'sh1', transmission: 't1'},
            {id: 'sh3', name: 'sh2', block: 'other', drivingShaft: 'sh2', transmission: 't2'},
        ],
        transmissions: [
            {id: 't1', master: 'sh1', slave: 'sh2'},
            {id: 't2', master: 'sh2', slave: 'sh3'},
        ],
        fulcrums: [{id: 'saved', shaft: 'sh2'}],
    }
    const draft = {
        ...saved,
        fulcrums: [...saved.fulcrums, {id: 'new', shaft: 'sh2'}],
        bearings: [{id: 'bearing', fulcrum: 'new'}],
        supplements: [{id: 'wheel', shaft: 'sh2'}],
        possible_defects: [{id: 'defect', fulcrumIds: ['new']}],
    }
    const result = removeItem(draft, 'shafts', 'sh2')
    expect(result.shafts).toEqual([
        saved.shafts[0],
        {id: 'sh3', name: 'sh2', block: 'other', drivingShaft: null, transmission: null},
    ])
    expect(result.transmissions).toEqual([
        {id: 't1', master: '', slave: ''},
        {id: 't2', master: '', slave: ''},
    ])
    expect(result.fulcrums).toEqual([])
    expect(result.bearings).toEqual([])
    expect(result.supplements).toEqual([])
    expect(result.possible_defects).toEqual([{id: 'defect', fulcrumIds: []}])
})

test('удаление нового блока очищает его элементы и разметку опор', () => {
    const unit = {
        ...base,
        blocks: [...base.blocks, {id: 'new'}],
        shafts: [
            ...base.shafts,
            {id: 'new-shaft', block: 'new'},
            {id: '__fp__', _fulcrum_placements: {'new-point': {number: 3}}},
        ],
        fulcrums: [{id: 'new-point', shaft: 'new-shaft'}],
        transmissions: [{id: 'new-gear', block: 'new'}],
        possible_defects: [{id: 'new-defect', block: 'new'}],
    }
    expect(removeBlock(unit, 'new')).toEqual({
        ...base,
        shafts: [...base.shafts, {id: '__fp__', _fulcrum_placements: {}}],
        possible_defects: [],
    })
})

test('после удаления промежуточного нового блока пересчитывает номера следующего', () => {
    const remaining = [
        {id: 'one', fulcrum: 'next-point', shaft: 'removed-shaft'},
        {id: 'two', fulcrumId: 'next-point', block: 'removed'},
        {id: 'conflict', fulcrum: 'removed-point', fulcrumId: 'next-point', block: 'removed'},
    ]
    const unit = {
        ...base,
        bearings: [...remaining, {id: 'old', fulcrumId: 'removed-point'}],
        blocks: [
            ...base.blocks,
            {id: 'removed', first_shaft: '3', first_fulcrum: '2'},
            {id: 'next', first_shaft: '4', first_fulcrum: '3'},
        ],
        shafts: [
            ...base.shafts,
            {id: 'removed-shaft', block: 'removed', number: '3'},
            {id: 'next-shaft', block: 'next', number: '4', name: 'Вал 4'},
        ],
        fulcrums: [
            {id: 'removed-point', shaft: 'removed-shaft', number: '2'},
            {id: 'next-point', shaft: 'next-shaft', number: '3'},
        ],
    }
    const result = removeBlock(unit, 'removed')
    expect(result.blocks).toEqual([
        base.blocks[0],
        {id: 'next', first_shaft: '3', first_fulcrum: '2'},
    ])
    expect(result.shafts.at(-1)).toMatchObject({id: 'next-shaft', number: '3', name: 'Вал 3'})
    expect(result.fulcrums).toEqual([{id: 'next-point', shaft: 'next-shaft', number: '2'}])
    expect(result.bearings).toEqual(remaining)
})

test('у чужих и бесхозных ДС снимается только ссылка, собственные удаляются вместе с опорой', () => {
    const local = {id: 'local', block: 'b', fulcrumIds: ['f', 'g']}
    const foreign = {id: 'foreign', block: 'other', fulcrumIds: ['f', 'g']}
    const legacy = {id: 'old', fulcrumIds: ['f']}
    const unit = {
        ...base,
        blocks: [...base.blocks, {id: 'other'}],
        fulcrums: [
            {id: 'f', shaft: 'sh1'},
            {id: 'g', block: 'other'},
        ],
        possible_defects: [local, foreign, legacy],
        diagnosticStatesForCheck: {
            contractVersion: 1,
            items: [
                {id: 'standalone', blockId: 'b', fulcrumIds: ['f']},
                {id: 'otherState', blockId: 'other', fulcrumIds: ['g', 'f']},
            ],
        },
    }
    const result = removeItem(unit, 'fulcrums', 'f')
    expect(result.possible_defects).toEqual([
        {...foreign, fulcrumIds: ['g']},
        {...legacy, fulcrumIds: []},
    ])
    expect(result.diagnosticStatesForCheck).toEqual({
        contractVersion: 1,
        items: [{id: 'otherState', blockId: 'other', fulcrumIds: ['g']}],
    })
    expect(unit.diagnosticStatesForCheck.items).toHaveLength(2)
})

test('удаление опоры убирает её подшипники и сохраняет остальные', () => {
    const unit = {
        ...base,
        fulcrums: [
            {id: 'f', shaft: 'sh2', block: 'b'},
            {id: 'other', block: 'b'},
        ],
        bearings: [
            {id: 'bearing', fulcrum: 'f'},
            {id: 'other-bearing', fulcrum: 'other'},
        ],
        possible_defects: [{id: 'defect', block: 'b', fulcrumIds: ['f', 'other']}],
    }
    const result = removeItem(unit, 'fulcrums', 'f')
    expect(result.fulcrums).toEqual([{id: 'other', block: 'b'}])
    expect(result.bearings).toEqual([{id: 'other-bearing', fulcrum: 'other'}])
    expect(result.possible_defects).toEqual([])
    expect(unit.bearings).toHaveLength(2)
})

test('удаление вала удаляет его опору с подшипником и снимает ссылку в дефекте', () => {
    const unit = {
        ...base,
        fulcrums: [
            {
                id: 'f',
                shaft: {value: 'sh2', label: 'Вал 2'},
                block: 'устаревший',
                number: '8',
                name: 'Точка',
            },
        ],
        bearings: [{id: 'bearing', fulcrum: 'f'}],
        possible_defects: [{id: 'defect', fulcrumIds: ['f']}],
    }
    const result = removeItem(unit, 'shafts', 'sh2')
    expect(result.shafts).toEqual([unit.shafts[0]])
    expect(result.fulcrums).toEqual([])
    expect(result.bearings).toEqual([])
    expect(result.possible_defects).toEqual([{id: 'defect', fulcrumIds: []}])
    expect(unit.fulcrums[0]?.shaft).toEqual({value: 'sh2', label: 'Вал 2'})
})

test('новый вал не переиспользует идентификатор удалённого исходного вала', () => {
    const removed = removeItem(base, 'shafts', 'sh2')
    const next = appendItem(removed, 'shafts', 'b', base.shafts)
    expect(next.shafts.at(-1)).toMatchObject({id: 'sh3', number: '2'})
    expect(base.shafts).toHaveLength(2)
})

test('служебная разметка опоры не мешает её удалению из черновика', () => {
    const unit = {
        ...base,
        shafts: [...base.shafts, {id: '__fp__', _fulcrum_placements: {f: {block: 'b', number: 1}}}],
        fulcrums: [{id: 'f', block: 'b'}],
    }
    expect(removeItem(unit, 'fulcrums', 'f').fulcrums).toHaveLength(0)
    expect(unit.shafts.at(-1)).toHaveProperty('_fulcrum_placements.f')
})

test('новый блок может использовать номер вала, освобождённый в черновике', () => {
    const draft = {
        ...base,
        blocks: [...base.blocks, {id: 'new', name: 'Блок 2', first_shaft: '2', first_fulcrum: '3'}],
        shafts: base.shafts.filter((shaft) => shaft.id !== 'sh2'),
    }
    expect(prepareDraft(base, draft).blocks.at(-1)).toMatchObject({
        first_shaft: '2',
        first_fulcrum: '3',
    })
})

test('изменение начального номера не блокирует подготовку', () => {
    const empty = {...base, shafts: []}
    const added = appendItem(empty, 'shafts', 'b')
    const changed = {...added, blocks: [{...added.blocks[0]!, first_shaft: '100'}]}
    expect(prepareDraft(empty, changed).blocks[0]?.first_shaft).toBe('100')
})

test('изменение первого вала обновляет сквозные номера без блокировки', () => {
    const unit = {
        ...base,
        blocks: [
            ...base.blocks,
            {id: 'other', name: 'Другой блок', first_shaft: '5', first_fulcrum: '3'},
        ],
        shafts: [...base.shafts, {id: 'other-shaft', block: 'other', number: '5'}],
    }
    const changed = patchItem(unit, 'blocks', 'b', 'first_shaft', '3')
    expect(prepareDraft(unit, changed).shafts.map((shaft) => shaft.number)).toEqual(['3', '4', '5'])
    const conflicting = patchItem(unit, 'blocks', 'b', 'first_shaft', '4')
    expect(prepareDraft(unit, conflicting).shafts.map((shaft) => shaft.number)).toEqual([
        '4',
        '5',
        '5',
    ])
})

test('новый блок с валом сохраняется одним черновиком с согласованными номерами', () => {
    const withBlock = appendItem(base, 'blocks', '')
    const blockId = withBlock.blocks.at(-1)!.id
    const withShaft = appendItem(withBlock, 'shafts', blockId)
    expect(prepareDraft(base, withShaft).shafts.at(-1)).toMatchObject({
        block: blockId,
        number: '3',
        drivingShaft: null,
    })
})

test('новый блок получает межремонтный период Legacy без изменения существующих блоков', () => {
    const withBlock = appendItem(base, 'blocks', '')
    const block = withBlock.blocks.at(-1)!
    expect(block.btwRepair).toBe(9000)
    expect(prepareDraft(base, withBlock).blocks.at(-1)?.btwRepair).toBe(9000)
    expect(withBlock.blocks[0]).toEqual(base.blocks[0])
    expect(base.blocks[0]).not.toHaveProperty('maintenancePeriod')
})

test('прежняя строка периода записывается единым числом часов', () => {
    const original = {...base, blocks: [{...base.blocks[0]!, maintenancePeriod: '9000'}]}
    const id = original.blocks[0]!.id
    const change = (key: string, value: string) =>
        prepareDraft(original, patchItem(original, 'blocks', id, key, value)).blocks[0]
    expect(change('name', 'Другой')).toHaveProperty('btwRepair', 9000)
    expect(change('name', 'Другой')).not.toHaveProperty('maintenancePeriod')
    expect(change('btwRepair', '8000')).toHaveProperty('btwRepair', 8000)
    expect(change('btwRepair', '8000')).not.toHaveProperty('maintenancePeriod')
    expect(change('btwRepair', '')).toHaveProperty('btwRepair', null)
    expect(() => change('btwRepair', '2147483648')).toThrow('целым числом часов')
})

test('новый блок получает согласованные значения и номер после наибольшего', () => {
    const source = {...base, blocks: [{...base.blocks[0]!, blockNumber: '4'}]}
    const draft = appendItem(source, 'blocks', '')
    expect(prepareDraft(source, draft).blocks.at(-1)).toMatchObject({
        blockNumber: 5,
        name: 'Блок 5',
        type: 1,
        btwRepair: 9000,
        maxSpeed: 7.1,
        first_shaft: '3',
        first_fulcrum: '2',
    })
    for (const key of ['maxVibration', 'lowerBound', 'upperBound']) {
        expect(draft.blocks.at(-1)).not.toHaveProperty(key)
    }
    expect(draft.blocks.at(-1)).not.toHaveProperty('foMin')
    expect(draft.blocks.at(-1)).not.toHaveProperty('foMax')
})

test('новый блок R13 передаёт Smax в мм/с, не преобразуя прежний maxVibration', () => {
    const old = {...base.blocks[0]!, maxVibration: '5.4'}
    const source = {...base, blocks: [old]}
    const standard = appendItem(source, 'blocks', '')
    expect(standard.blocks.at(-1)?.maxSpeed).toBe(7.1)
    standard.blocks.at(-1)!.maxSpeed = '8.3'
    const saved = prepareDraft(source, standard)
    expect(saved.blocks[0]).toEqual(old)
    expect(saved.blocks.at(-1)).toMatchObject({maxSpeed: 8.3})
    expect(saved.blocks.at(-1)).not.toHaveProperty('maxVibration')
    const reset = structuredClone(saved)
    reset.blocks.at(-1)!.maxSpeed = '0'
    expect(prepareDraft(saved, reset).blocks.at(-1)).not.toHaveProperty('maxSpeed')
})

test('явные нули снимают предел и диапазон рабочего блока, сохраняя остальные поля', () => {
    const saved = {...base.blocks[0]!, maxSpeed: 7.1, foMin: 46, foMax: 50}
    const source = {...base, blocks: [saved]}
    const reset = {...saved, maxSpeed: '0.0', foMin: 0, foMax: '0'}
    expect(prepareDraft(source, {...source, blocks: [reset]}).blocks).toEqual(base.blocks)
    const copied = {...saved, lowerBound: '46', upperBound: '50'}
    const fromStandard = {...base, blocks: [copied]}
    expect(prepareDraft(fromStandard, fromStandard).blocks).toEqual([saved])
    expect(prepareDraft(fromStandard, {...base, blocks: [reset]}).blocks).toEqual(base.blocks)
    expect(() => prepareDraft(source, {...source, blocks: [{...saved, foMin: '0'}]})).toThrow(
        'Укажите обе границы',
    )
    expect(() => prepareDraft(source, {...source, blocks: [{...saved, maxSpeed: '-1'}]})).toThrow(
        'положительным',
    )
})

test('при сохранении можно дополнить неполный диапазон, но нельзя стереть заданные параметры пустой строкой', () => {
    const block = {...base.blocks[0]!, maxSpeed: 7.1, foMin: 46}
    const partial = {...base, blocks: [block]}
    const complete = prepareDraft(partial, {...partial, blocks: [{...block, foMax: '50'}]})
    expect(complete.blocks[0]).toMatchObject({maxSpeed: 7.1, foMin: 46, foMax: 50})
    expect(() => prepareDraft(partial, {...partial, blocks: [{...block, foMin: ''}]})).toThrow(
        'Укажите обе границы',
    )
    expect(() =>
        prepareDraft(complete, {...complete, blocks: [{...complete.blocks[0]!, maxSpeed: ''}]}),
    ).toThrow('Укажите максимальную виброскорость')
    expect(() =>
        prepareDraft(complete, {
            ...complete,
            blocks: [{...complete.blocks[0]!, foMin: '', foMax: ''}],
        }),
    ).toThrow('Укажите обе границы')
    expect(
        prepareDraft(base, {
            ...base,
            blocks: [{...base.blocks[0]!, maxSpeed: '', foMin: '', foMax: ''}],
        }).blocks[0],
    ).toEqual(base.blocks[0])
})

test('новый вал получает две опоры как в Vue', () => {
    const next = appendItem(base, 'shafts', 'b')
    const shaft = next.shafts.at(-1)!
    expect(shaft.name).toBe('Вал 3')
    expect(next.fulcrums).toHaveLength(2)
    expect(next.fulcrums.map((f) => f.shaft)).toEqual([shaft.id, shaft.id])
    expect(next.fulcrums.map((f) => f.number)).toEqual(['1', '2'])
})

test('опору можно добавить и подготовить к сохранению без вала', () => {
    const source = {...base, shafts: []}
    const draft = appendItem(source, 'fulcrums', 'b')
    expect(draft.fulcrums[0]).toMatchObject({block: 'b', shaft: '', number: '1'})
    expect(prepareDraft(source, draft).fulcrums[0]).toMatchObject({
        block: 'b',
        shaft: '',
        number: 1,
    })
})

test('дефект с отсутствующей опорой не блокирует подготовку', () => {
    const draft = {
        ...base,
        possible_defects: [{id: 'd', diag_state_id: 10, block: 'b', fulcrumIds: []}],
    }
    expect(prepareDraft(base, draft).possible_defects).toEqual(draft.possible_defects)
    const unresolved = {
        ...draft,
        possible_defects: [{...draft.possible_defects[0]!, fulcrumIds: ['missing']}],
    }
    expect(prepareDraft(base, unresolved).possible_defects).toEqual(unresolved.possible_defects)
})

test('дефект без опор проходит подготовку для проверки по процессору', () => {
    const unit = {...base, possible_defects: [{id: 'd', diag_state_id: 10, fulcrumIds: []}]}
    expect(prepareDraft(unit, {...unit, name: 'Изменённое имя'}).name).toBe('Изменённое имя')
})

test('занятый номер опоры не блокирует подготовку', () => {
    const unit = {
        ...base,
        blocks: [...base.blocks, {id: 'other', name: 'Другой блок', first_fulcrum: '2'}],
        fulcrums: [{id: 'other-f', block: 'other', number: 2}],
    }
    const draft = appendItem(unit, 'shafts', 'b')
    expect(draft.fulcrums.map((row) => Number(row.number))).toEqual([2, 1, 2])
    expect(prepareDraft(unit, draft).fulcrums).toHaveLength(3)
    expect(unit.fulcrums).toHaveLength(1)
})

test('автоматические начала пустого блока учитывают новые валы и опоры других блоков', () => {
    const empty = {...base, shafts: [], fulcrums: []}
    const created = appendItem(empty, 'blocks', '')
    const blockId = created.blocks.at(-1)!.id
    const changed = appendItem(appendItem(created, 'shafts', 'b'), 'shafts', 'b')
    const result = appendItem(changed, 'shafts', blockId, [], {shaft: true, fulcrum: true})
    expect(result.blocks.at(-1)).toMatchObject({first_shaft: '3', first_fulcrum: '5'})
    expect(result.shafts.at(-1)).toMatchObject({number: '3'})
    expect(result.fulcrums.slice(-2).map((f) => f.number)).toEqual(['5', '6'])
})

test('ручное начало сохраняется в черновике, а при сохранении указаны оба блока', () => {
    const empty = {...base, shafts: [], fulcrums: []}
    const created = appendItem(empty, 'blocks', '')
    const blockId = created.blocks.at(-1)!.id
    const changed = appendItem(appendItem(created, 'shafts', 'b'), 'shafts', 'b')
    const draft = appendItem(changed, 'shafts', blockId, [], {shaft: false, fulcrum: true})
    expect(draft.shafts.at(-1)).toMatchObject({block: blockId, number: '2'})
    expect(prepareDraft(empty, draft).shafts.at(-1)?.number).toBe('2')
})

test('добавляет блок и вал без crypto.randomUUID, как на HTTP', () => {
    const original = Object.getOwnPropertyDescriptor(crypto, 'randomUUID')
    Object.defineProperty(crypto, 'randomUUID', {value: undefined, configurable: true})
    try {
        const withBlock = appendItem(base, 'blocks', '')
        const blockId = withBlock.blocks.at(-1)!.id
        const withShaft = appendItem(withBlock, 'shafts', blockId)
        expect(blockId).toMatch(/^bk_/)
        expect(withShaft.shafts.at(-1)?.block).toBe(blockId)
    } finally {
        if (original) Object.defineProperty(crypto, 'randomUUID', original)
        else Reflect.deleteProperty(crypto, 'randomUUID')
    }
})

test('удаление передачи снимает её назначение с валов без блокировки', () => {
    const unit = {
        ...base,
        shafts: [base.shafts[0]!, {...base.shafts[1]!, drivingShaft: 'sh1', transmission: 't'}],
        transmissions: [{id: 't', block: 'b', master: 'sh1', slave: 'sh2'}],
    }
    const result = removeItem(unit, 'transmissions', 't')
    expect(result.transmissions).toEqual([])
    expect(result.shafts[1]).toMatchObject({drivingShaft: 'sh1', transmission: null})
})

test('несогласованные номера и незавершённые связи не блокируют подготовку черновика', () => {
    const draft = {
        ...base,
        shafts: [base.shafts[0]!, {...base.shafts[1]!, number: '1', transmission: 'missing'}],
    }
    expect(prepareDraft(base, draft).shafts[1]).toMatchObject({
        number: '1',
        transmission: 'missing',
    })
})

test('опору можно добавить при занятом номере в черновике', () => {
    const unit = {...base, fulcrums: [{id: 'f', block: 'other', number: 1}]}
    expect(appendItem(unit, 'fulcrums', 'b').fulcrums).toHaveLength(2)
})

test('вал можно добавить при несогласованной нумерации черновика', () => {
    const unit = {...base, shafts: [base.shafts[0]!, {...base.shafts[1]!, number: '1'}]}
    expect(appendItem(unit, 'shafts', 'b').shafts).toHaveLength(3)
})
