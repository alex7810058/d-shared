import {expect, test} from 'vitest'

import type {Std500Replacement} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'
import {wireRoute} from '../../../Tests/fixtures'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'
import {
    appendStd500GroupItems,
    preserveStd500RemainingItems,
    replaceStd500GroupItems,
} from './std500-fulcrum'

function route(): MeasureRoute {
    const raw = serverPreviewResponse(wireRoute, [1, 2]).measureRoute
    return {
        ...wireRoute,
        items: raw.items.map((item, index) => ({
            ...item,
            id: 81 + index,
            raw: {...item, id: 81 + index},
        })),
        raw: {...wireRoute, ...raw, routeContractVersion: 5},
    }
}

const target: Std500Replacement = {
    action: 'replace-direction-standard',
    targetFulcrumNo: 1,
    targetDirection: 'Vert',
}

test('дополняет неполное направление, сохраняет ID совпавшего слота и все соседние объекты', () => {
    const base = route()
    const draft = {...base, items: base.items.filter((item) => item.id !== 84)}
    const generated = {
        ...base,
        items: base.items
            .filter((item) => item.id === 83 || item.id === 84)
            .map((item, index) => ({...item, id: -index - 1})),
    }
    const next = replaceStd500GroupItems(draft, base, target, generated)
    expect(next.items.map((item) => item.id)).toEqual([81, 82, 83, 84, 85, 86, 87, 88, 89, 90])
    for (const neighbor of draft.items.filter((item) => item.id !== 83))
        expect(next.items.find((item) => item.id === neighbor.id)).toBe(neighbor)
    expect(draft.items).toHaveLength(9)
})

test.each(['empty', 'neighbor', 'duplicate', 'persisted'] as const)(
    'отклоняет ошибочную генерацию %s без изменения исходного состава',
    (invalid) => {
        const draft = route()
        const item = draft.items.find((item) => item.id === 83)!
        const neighbor = draft.items.find((item) => item.id === 81)!
        const items =
            invalid === 'empty'
                ? []
                : invalid === 'neighbor'
                  ? [{...neighbor, id: -1}]
                  : invalid === 'duplicate'
                    ? [
                          {...item, id: -1},
                          {...item, id: -2},
                      ]
                    : [item]
        const original = structuredClone(draft)
        expect(() => replaceStd500GroupItems(draft, draft, target, {...draft, items})).toThrow(
            'Не удалось получить список функций для замены',
        )
        expect(draft).toEqual(original)
    },
)

test('добавление распределяет временные ID без коллизии с уже добавленными функциями', () => {
    const base = route()
    const source = {
        ...base,
        items: base.items
            .slice(0, 5)
            .map((item, index) => (index === 0 ? {...item, id: -1} : item)),
    }
    const generated = {...base, items: [{...base.items[7]!, id: -1}]}
    const next = appendStd500GroupItems(
        source,
        {
            action: 'add-function',
            targetFulcrumNo: 2,
            targetDirection: 'Vert',
            mode: 'Ordinary',
        },
        generated,
    )
    expect(next.items.slice(0, 5)).toEqual(source.items)
    expect(next.items[5]).toMatchObject({id: -2, sortOrder: 5, raw: {id: -2, sortOrder: 5}})
    expect(source.items[0]!.id).toBe(-1)
})

test('удаление отклоняет неожиданный перенос выжившей функции в другой слот', () => {
    const source = route()
    const moved = {...source.items[5]!, id: source.items[0]!.id}
    expect(() => preserveStd500RemainingItems(source, {...source, items: [moved]})).toThrow(
        'изменился адрес оставшейся функции',
    )
    expect(source.items).toHaveLength(10)
})
