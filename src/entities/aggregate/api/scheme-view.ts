import {getUnitList} from '@/shared/api'

import {parseAggregateConfiguration} from '../model/configuration'
import {fulcrumBearingLetter} from '../utils/bearing-links'
import {nestedItems, schemeElements, schemeElementName} from '../utils/elements'
import {schemeNoteOffset, schemeTextRect} from '../utils/placement'
import {schemeImagesApi} from './scheme-images-api'

function reference(value: unknown): string | undefined {
    if (value && typeof value === 'object')
        return reference('value' in value ? value.value : 'id' in value ? value.id : null)
    return typeof value === 'string' && value ? value : undefined
}

type SchemeFulcrum = {
    id: string
    number: number
    functional: ReturnType<typeof schemeTextRect>
    cinematic: ReturnType<typeof schemeTextRect>
    note?: {
        functional: ReturnType<typeof schemeNoteOffset>
        cinematic: ReturnType<typeof schemeNoteOffset>
        description?: string
        vertical?: boolean
        bearing?: 'К' | 'С'
    }
}

/** Читает текущие схемы и области целевых элементов для просмотра на других страницах. */
export async function loadAggregateScheme(
    uid: number,
    cachedRows?: unknown[],
    cachedImages?: Awaited<ReturnType<typeof schemeImagesApi.load>>,
) {
    const [rows, images] = await Promise.all([
        cachedRows ?? getUnitList(),
        cachedImages ?? schemeImagesApi.load(uid),
    ])
    const unit = parseAggregateConfiguration(rows, uid)
    const bearings = nestedItems(unit.bearings)
    const points = schemeElements(unit, 'fulcrum')
    const numbers = points.map((f) => Number(f.number ?? f.id.replace(/^f/, '')))
    const fulcrums = points.flatMap<SchemeFulcrum>((f, index) => {
        const number = numbers[index]!
        if (
            !Number.isSafeInteger(number) ||
            number < 1 ||
            numbers.indexOf(number) !== numbers.lastIndexOf(number)
        )
            return []
        return [
            {
                id: f.id,
                number,
                functional: schemeTextRect(f, 'functional'),
                cinematic: schemeTextRect(f, 'cinematic'),
                note: {
                    functional: schemeNoteOffset(f, 'functional'),
                    cinematic: schemeNoteOffset(f, 'cinematic'),
                    description: typeof f.name === 'string' ? f.name.trim() : undefined,
                    ...(unit.name.includes('(В)') && {vertical: true}),
                    bearing: fulcrumBearingLetter(bearings, f.id),
                },
            },
        ]
    })
    const elements = (['block', 'fulcrum', 'shaft', 'transmission', 'supplement'] as const).flatMap(
        (kind) =>
            (kind === 'block'
                ? unit.blocks.filter((block) => block.id !== '__fp__')
                : schemeElements(unit, kind)
            ).map((item, index) => {
                const fulcrum =
                    kind === 'fulcrum' ? fulcrums.find((f) => f.id === item.id) : undefined
                const shaftId = reference(item.shaft ?? item.shaftId)
                const shaft = shaftId ? unit.shafts.find((s) => s.id === shaftId) : undefined
                const blockId = reference(
                    shaft?.block ?? shaft?.blockId ?? item.block ?? item.blockId,
                )
                return {
                    id: item.id,
                    kind,
                    blockId,
                    shaftId,
                    label:
                        kind === 'block'
                            ? typeof item.name === 'string' && item.name.trim()
                                ? item.name
                                : `Блок ${index + 1}`
                            : schemeElementName(item, kind),
                    functional: fulcrum?.functional ?? schemeTextRect(item, 'functional'),
                    cinematic: fulcrum?.cinematic ?? schemeTextRect(item, 'cinematic'),
                }
            }),
    )
    const texts = schemeElements(unit, 'text').map((item) => ({
        id: item.id,
        blockId: reference(item.block ?? item.blockId),
        text: typeof item.text === 'string' ? item.text : '',
        fontSize:
            Number.isFinite(Number(item.fontSize)) && Number(item.fontSize) > 0
                ? Number(item.fontSize)
                : 14,
        color: typeof item.color === 'string' ? item.color : '#1f2937',
        functional: schemeTextRect(item, 'functional'),
        cinematic: schemeTextRect(item, 'cinematic'),
    }))
    return {images, fulcrums, elements, texts}
}
