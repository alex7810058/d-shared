import {schemeImagesApi} from '@/entities/aggregate'

import {aggregateDraftApi, type AggregateDraft} from './aggregate-draft-api'
import {AggregateReloadRequiredError} from './save-errors'

type SchemeImages = {functional: string; cinematic: string}

/** Сохраняет общий черновик и изображения схем. */
export async function saveAggregateWithSchemes(
    original: AggregateDraft,
    draft: AggregateDraft,
    before: SchemeImages,
    after: SchemeImages,
): Promise<{rows: unknown[]; images: SchemeImages}> {
    const kinds = ['functional', 'cinematic'] as const
    const changed = kinds.filter((kind) => before[kind] !== after[kind])
    const rows = await aggregateDraftApi.save(original, draft)
    if (changed.length) {
        try {
            for (const kind of changed) await schemeImagesApi.save(original.id, kind, after[kind])
            const actual = await schemeImagesApi.load(original.id)
            if (changed.some((kind) => actual[kind] !== after[kind]))
                throw Error('Данные отличаются')
            return {rows, images: actual}
        } catch (error) {
            throw new AggregateReloadRequiredError(
                'Агрегат записан, но запись изображений не подтверждена. Загрузите сохранённые данные перед повтором.',
                {cause: error},
            )
        }
    }
    return {rows, images: after}
}
