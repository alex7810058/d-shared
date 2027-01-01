import {expect, test} from 'vitest'

import {loadAggregateScheme} from '@/entities/aggregate'

import {schemeAreas} from './scheme-areas'

const size = {width: 400, height: 200}
const surface = {width: 200, height: 100}
const placement = {functional: '(100,50)(200,100)', cinematic: '(25%,25%)(50%,50%)'}
const row = {
    id: 12,
    name: 'Редуктор',
    deleted_at: null,
    blocks: [
        {id: 'b', placement},
        {id: 'b2', placement},
    ],
    shafts: [
        {id: 's1', block: 'b', placement},
        {id: 's2', block: 'b', placement},
        {id: 's3', block: 'b2', placement},
        {id: '__fp__', _texts: [{id: 'txt', text: 'Вход', block: 'b', placement}]},
    ],
    supplements: [
        {id: 'w2', shaft: 's2', placement},
        {id: 'w1', shaft: 's1', placement},
    ],
    fulcrums: [{id: 'f', number: 1, shaft: 's1', placement}],
    transmissions: [{id: 't', block: 'b', placement}],
}
const images = {functional: '1.png', cinematic: '2.png'}

test.each(['functional', 'cinematic'] as const)(
    'при наложении областей сначала проверяется весь первый блок — %s',
    async (kind) => {
        const data = await loadAggregateScheme(12, [row], images)
        const areas = schemeAreas(data, kind, size, surface)
        expect(areas.map((a) => [a.kind, a.id])).toEqual([
            ['text', 'txt'],
            ['note', 'f'],
            ['fulcrum', 'f'],
            ['shaft', 's1'],
            ['supplement', 'w1'],
            ['shaft', 's2'],
            ['supplement', 'w2'],
            ['transmission', 't'],
            ['block', 'b'],
            ['shaft', 's3'],
            ['block', 'b2'],
        ])
        expect(areas[1]?.note?.line).toMatchObject({x1: 75, y1: 37.5})
        expect(areas[2]?.style).toEqual({left: '25%', top: '25%', width: '25%', height: '25%'})
    },
)

test('нет области блока по умолчанию, недопустимые границы и дубли не открывают меню', async () => {
    const data = await loadAggregateScheme(
        12,
        [
            {
                ...row,
                blocks: [{id: 'b'}],
                supplements: [],
                fulcrums: [],
                shafts: [
                    {id: 's', block: 'b', placement},
                    {id: 's', block: 'b', placement},
                ],
                transmissions: [
                    {id: 'outside', block: 'b', placement: {functional: '(0,0)(401,200)'}},
                    {id: 'zero', block: 'b', placement: {functional: '(1,1)(1,3)'}},
                    {id: 'edge', block: 'b', placement: {functional: '(0,0)(400,200)'}},
                ],
            },
        ],
        images,
    )
    expect(schemeAreas(data, 'functional', size, surface).map((a) => a.id)).toEqual(['edge'])
})

test('У вертикальной машины описание заменяет номер, радиальные направления идут после осевого', async () => {
    const data = await loadAggregateScheme(
        12,
        [{...row, name: 'Насос (В)', fulcrums: [{...row.fulcrums[0], name: 'Привод'}]}],
        images,
    )
    const note = schemeAreas(data, 'functional', size, surface, [
        {fulcrumNumber: 1, direction: 'В', value: 1.75},
        {fulcrumNumber: 1, direction: 'Г', value: 2},
        {fulcrumNumber: 1, direction: 'О', value: 1.5},
    ]).find((a) => a.kind === 'note')?.note
    expect(note).toMatchObject({heading: 'Привод', rows: ['О 1,50', 'R1 1,75', 'R2 2,00']})
})

test('У опоры без описания показаны номер, первый подшипник и только положительные скорости', async () => {
    const data = await loadAggregateScheme(
        12,
        [
            {
                ...row,
                bearings: [
                    {id: 'one', fulcrum: 'f', kind: 'slide'},
                    {id: 'two', fulcrum: 'f', kind: 'rolling'},
                ],
            },
        ],
        images,
    )
    const note = schemeAreas(data, 'functional', size, surface, [
        {fulcrumNumber: 1, direction: 'В', value: 0},
        {fulcrumNumber: 1, direction: 'Г', value: 3},
        {fulcrumNumber: 1, direction: 'О', value: null},
    ]).find((a) => a.kind === 'note')?.note
    expect(note).toMatchObject({heading: '1 С', rows: ['Г 3,00']})
})
