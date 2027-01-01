import {expect, test} from 'vitest'

import {userParameterContract, type CatalogItem} from '@/entities/catalog'

import {initialParameterDraft, readParameterDraft} from './diagnostic-parameter-draft'
import {parameterSaveDetails, validateParameterDraft} from './diagnostic-parameter-save'

test('мастер открывает автоматически установленную виброскорость без выбора нового типа спектра', () => {
    const item: CatalogItem = {
        id: 8,
        catalog_id: 1,
        catalog_category_id: null,
        parent_id: null,
        name: 'В.Виброскорость',
        path: null,
        ciid: 'user-dp:8',
        order_index: 0,
        deleted_at: null,
        details: {
            contract: userParameterContract,
            processorScheme: 2,
            targetEntryNumber: 3,
            flags: {frequency: 'All', spectrumType: 'Any', directions: ['Vert'], units: 'Speed'},
            limits: {highScript: '0.9 * Smax', lowScript: '0'},
        },
    }
    expect(readParameterDraft(item, [item]).spectrumType).toBeUndefined()
    const edit = {mode: 'edit', item} as const
    const draft = initialParameterDraft(edit, [item])
    expect(draft.spectrumType).toBe('Ordinary')
    draft.high = '0.8 * Smax'
    expect(validateParameterDraft(draft, edit)).toBeUndefined()
    expect(parameterSaveDetails(draft, edit, draft.scheme)).toMatchObject({
        limits: {highScript: draft.high, lowScript: '0'},
        flags: {spectrumType: 'Ordinary', units: 'Speed', directions: ['Vert']},
    })
    expect(initialParameterDraft({mode: 'copy', item}, [item]).spectrumType).toBe('Ordinary')
    expect(validateParameterDraft({...draft, spectrumType: 'Any'}, {mode: 'new'})).toContain(
        'спектра',
    )
})

test('без выбранного ДП или с неизвестным типом мастер начинает с амплитуды', () => {
    const selected: CatalogItem = {
        id: 8,
        catalog_id: 1,
        catalog_category_id: null,
        parent_id: null,
        name: 'Старый ДП',
        path: null,
        ciid: '51',
        order_index: 0,
        deleted_at: null,
        details: {processorScheme: 999, targetEntryNumber: 5},
    }
    const initial = initialParameterDraft({mode: 'new'}, [])
    expect(initial.scheme).toBe('4')
    expect(initialParameterDraft({mode: 'new', selected}, [selected])).toEqual(initial)
})

test('новый ДП сохраняет Fzub = 1 для схем A и R даже при выключенном широком усреднении', () => {
    const entry = {mode: 'new'} as const
    const draft = initialParameterDraft(entry, [])
    expect(draft.averageWide).toBe(false)
    expect(draft.gearFrequency).toBe('1')
    for (const scheme of ['4', '5']) {
        const details = parameterSaveDetails({...draft, scheme}, entry, draft.scheme)
        expect(details.gearMeshFrequencyScript).toBe('1')
    }
})

test.each(['copy', 'edit'] as const)(
    'режим %s сохраняет исходную формулу или пустое Fzub',
    (mode) => {
        for (const gearMeshFrequencyScript of ['20 * Fo', null]) {
            const item: CatalogItem = {
                id: 8,
                catalog_id: 1,
                catalog_category_id: null,
                parent_id: null,
                name: 'Параметр R',
                path: null,
                ciid: 'user-dp:8',
                details: {processorScheme: 5, gearMeshFrequencyScript},
                order_index: 0,
                deleted_at: null,
            }
            const entry = {mode, item}
            const draft = initialParameterDraft(entry, [item])
            expect(draft.gearFrequency).toBe(gearMeshFrequencyScript ?? '')
            expect(parameterSaveDetails(draft, entry, draft.scheme).gearMeshFrequencyScript).toBe(
                gearMeshFrequencyScript,
            )
        }
    },
)

test('после очистки уставки форма не восстанавливает значение из поставки', () => {
    const item: CatalogItem = {
        id: 8,
        catalog_id: 1,
        catalog_category_id: null,
        parent_id: null,
        name: 'Параметр R',
        path: null,
        ciid: '51',
        order_index: 0,
        deleted_at: null,
        details: {
            processor: {scheme: 5},
            limits: {
                high: {dumpScript: '6', effectiveScript: null, resolution: 'catalog-edit'},
                low: {dumpScript: '2', effectiveScript: null, resolution: 'catalog-edit'},
            },
        },
    }
    const draft = initialParameterDraft({mode: 'edit', item}, [item])
    expect(draft.high).toBe('')
    expect(draft.low).toBe('')
    const tech = {
        ...item,
        details: {processor: {scheme: 10}, techChannelId: null, techOutputMode: null},
    }
    const entry = {mode: 'edit', item: tech} as const
    const old = initialParameterDraft(entry, [tech])
    expect(validateParameterDraft(old, entry)).toBeUndefined()
    expect(validateParameterDraft(old, {mode: 'new'})).toContain('канала')
})
