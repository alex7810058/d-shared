import {expect, test} from 'vitest'

import {userParameterContract, type CatalogItem} from '@/entities/catalog'

import {parameterFilterFacets, parseParameterRuleTargets} from './parameter-rule-targets'

const parameter: CatalogItem = {
    id: 15,
    catalog_id: 1,
    catalog_category_id: null,
    parent_id: null,
    name: 'A(Fo)',
    path: null,
    ciid: '459',
    order_index: 0,
    deleted_at: null,
    details: {targetEntryNumber: 12},
}
const custom = {
    ...parameter,
    id: 21,
    ciid: 'user-dp:21',
    details: {contract: userParameterContract, name: 'Пользовательский ДП', targetEntryNumber: 3},
}

test('объединяет все группы и правила по расчётным номерам, независимо от названия и позиции', () => {
    const locators = [{referenceParameterId: 459, targetNumber: 1}]
    const rules = parseParameterRuleTargets({
        graphJson: JSON.stringify({
            states: [
                {
                    targetClassId: 168,
                    associations: [{locators}, {locators: [{referenceParameterId: 21}]}],
                },
                {targetClassId: 164, associations: [{locators}, {locators}]},
                {targetClassId: 999, associations: [{locators}]},
            ],
        }),
    })
    const sameName = {...parameter, id: 459, ciid: '460'}
    const facets = parameterFilterFacets([parameter, custom, sameName], rules)
    expect(facets.get(15)?.targets).toEqual(new Set(['Блок', 'Вал', 'Муфта']))
    expect(facets.get(21)?.targets).toEqual(new Set(['Опора', 'Вал']))
    expect(facets.get(459)?.targets).toEqual(new Set(['Блок']))
})

test('при совпадении расчётных номеров штатного и пользовательского ДП оставляет собственные цели', () => {
    const rules = new Map([[21, new Set(['Вал'])]])
    const facets = parameterFilterFacets([{...parameter, ciid: '21'}, custom], rules)
    expect(facets.get(15)?.targets).toEqual(new Set(['Блок']))
    expect(facets.get(21)?.targets).toEqual(new Set(['Опора']))
})
