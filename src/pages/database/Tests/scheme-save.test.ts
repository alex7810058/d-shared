import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {AggregateReloadRequiredError} from '../api/save-errors'
import {saveAggregateWithSchemes} from '../api/scheme-save'

const unit = {
    id: 12,
    name: 'Агрегат',
    deleted_at: null,
    blocks: [],
    shafts: [],
    fulcrums: [],
    transmissions: [],
}
const before = {functional: 'old', cinematic: ''}
const after = {functional: 'new', cinematic: 'second'}
afterEach(() => vi.restoreAllMocks())

test('общая запись сохраняет обе схемы и проверяет повторное чтение', async () => {
    const load = vi.spyOn(schemeImagesApi, 'load').mockResolvedValue(after)
    const save = vi.spyOn(schemeImagesApi, 'save').mockResolvedValue()
    const aggregate = vi.spyOn(aggregateDraftApi, 'save').mockResolvedValue([unit])
    await expect(saveAggregateWithSchemes(unit, unit, before, after)).resolves.toEqual({
        rows: [unit],
        images: after,
    })
    expect(aggregate).toHaveBeenCalledOnce()
    expect(save.mock.calls).toEqual([
        [12, 'functional', 'new'],
        [12, 'cinematic', 'second'],
    ])
    expect(load).toHaveBeenCalledTimes(1)
})

test('изменение другой схемы не блокирует сохранение выбранной схемы', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({
        functional: 'new',
        cinematic: 'changed elsewhere',
    })
    vi.spyOn(schemeImagesApi, 'save').mockResolvedValue()
    const aggregate = vi.spyOn(aggregateDraftApi, 'save').mockResolvedValue([unit])
    await expect(
        saveAggregateWithSchemes(unit, unit, before, {...before, functional: 'new'}),
    ).resolves.toEqual({rows: [unit], images: {functional: 'new', cinematic: 'changed elsewhere'}})
    expect(aggregate).toHaveBeenCalledOnce()
})

test('частичная запись блокирует повтор до перечитывания', async () => {
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue(before)
    vi.spyOn(aggregateDraftApi, 'save').mockResolvedValue([unit])
    vi.spyOn(schemeImagesApi, 'save').mockRejectedValue(Error('нет связи'))
    await expect(saveAggregateWithSchemes(unit, unit, before, after)).rejects.toBeInstanceOf(
        AggregateReloadRequiredError,
    )
})
