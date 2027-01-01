import {expect, test, vi} from 'vitest'

const loadImages = vi.hoisted(() => vi.fn<() => Promise<{functional: string; cinematic: string}>>())
import {loadAggregateScheme} from '../../index'

vi.mock('../scheme-images-api', () => ({schemeImagesApi: {load: loadImages}}))

test('подписывает подшипники у своих опор и пропускает противоречивые связи', async () => {
    loadImages.mockResolvedValue({functional: '', cinematic: ''})
    const result = await loadAggregateScheme(8, [
        {
            id: 8,
            deleted_at: null,
            name: 'Агрегат',
            blocks: [],
            shafts: [],
            transmissions: [],
            fulcrums: ['f1', 'f2', 'f3', 'f4'].map((id) => ({id})),
            bearings: [
                {id: 'old', fulcrumId: 'f1', kind: 'rolling'},
                {id: 'new', fulcrum: 'f2', kind: 'slide'},
                {id: 'conflict', fulcrum: 'f3', fulcrumId: 'f4', kind: 'rolling'},
            ],
        },
    ])
    expect(result.fulcrums.map((row) => row.note?.bearing)).toEqual([
        'К',
        'С',
        undefined,
        undefined,
    ])
})

test('читает разметку опор, валов, передач и дополнений на обеих схемах', async () => {
    loadImages.mockResolvedValue({functional: '', cinematic: ''})
    const placement = {functional: '(10%,20%)(40%,60%)', cinematic: '(20%,30%)(60%,80%)'}
    const item = (id: string) => ({id, placement})
    const result = await loadAggregateScheme(8, [
        {
            id: 8,
            deleted_at: null,
            name: 'Агрегат',
            blocks: [],
            shafts: [item('s1')],
            fulcrums: [{...item('f1'), number: 1}],
            transmissions: [item('t1')],
            supplements: [item('sp1')],
        },
    ])
    expect(result.elements.map((e) => [e.kind, e.id])).toEqual([
        ['fulcrum', 'f1'],
        ['shaft', 's1'],
        ['transmission', 't1'],
        ['supplement', 'sp1'],
    ])
    for (const e of result.elements) {
        expect(e.functional).not.toBeNull()
        expect(e.cinematic).not.toBeNull()
    }
})

test.each([{id: 'f2'}, {id: 'f2', number: '', placement: {functional: '(0, 0)(10, 10)'}}])(
    'восстанавливает размещение опоры из служебной записи: %j',
    async (fulcrum) => {
        loadImages.mockResolvedValue({functional: '', cinematic: ''})
        const result = await loadAggregateScheme(8, [
            {
                id: 8,
                deleted_at: null,
                name: 'Агрегат',
                blocks: [],
                shafts: [
                    {
                        id: '__fp__',
                        _fulcrum_placements: {
                            f2: {
                                number: 2,
                                placement: {
                                    functional: '(20, 30)(60, 80)',
                                    cinematic: '(10%, 20%)(30%, 40%)',
                                    notes: {functional: {dx: 12, dy: -6}},
                                },
                            },
                        },
                    },
                ],
                fulcrums: [fulcrum],
                transmissions: [],
            },
        ])
        expect(result.fulcrums).toEqual([
            {
                id: 'f2',
                number: 2,
                functional: {unit: 'px', rect: {x: 20, y: 30, width: 40, height: 50}},
                cinematic: {unit: '%', rect: {x: 10, y: 20, width: 20, height: 20}},
                note: {functional: {dx: 12, dy: -6}, cinematic: {dx: 0, dy: 0}},
            },
        ])
        expect(result.elements).toHaveLength(1)
        expect(result.elements[0]?.functional).toEqual(result.fulcrums[0]?.functional)
    },
)

test('передаёт в пометку описание вертикальной опоры и тип первого подшипника', async () => {
    const result = await loadAggregateScheme(
        8,
        [
            {
                id: 8,
                deleted_at: null,
                name: 'Насос (В)',
                blocks: [],
                shafts: [],
                transmissions: [],
                fulcrums: [{id: 'f2', number: 2, name: '  Привод  '}],
                bearings: [
                    {id: 'slide', fulcrum: 'f2', kind: 'slide'},
                    {id: 'rolling', fulcrum: 'f2', kind: 'rolling'},
                ],
            },
        ],
        {functional: '', cinematic: ''},
    )
    expect(result.fulcrums[0]?.note).toMatchObject({
        description: 'Привод',
        vertical: true,
        bearing: 'С',
    })
})

test('не отображает удалённый агрегат', async () => {
    loadImages.mockResolvedValue({functional: '', cinematic: ''})
    await expect(
        loadAggregateScheme(8, [
            {
                id: 8,
                deleted_at: '2026-11-02',
                name: 'Удалён',
                blocks: [],
                shafts: [],
                fulcrums: [],
                transmissions: [],
            },
        ]),
    ).rejects.toThrow('Агрегат удалён')
})

test('читает области блоков и текст из конфигурации рабочей базы', async () => {
    loadImages.mockResolvedValue({functional: '', cinematic: ''})
    const placement = {functional: '(10,20)(110,60)', cinematic: '(10%,20%)(60%,40%)'}
    const result = await loadAggregateScheme(8, [
        {
            id: 8,
            deleted_at: null,
            name: 'Агрегат',
            blocks: [{id: 'b1', name: 'Двигатель', placement}],
            shafts: [
                {
                    id: '__fp__',
                    _texts: [
                        {id: 'text1', text: 'Привод', fontSize: 18, color: '#123456', placement},
                    ],
                },
            ],
            fulcrums: [],
            transmissions: [],
        },
    ])
    expect(result.elements).toEqual([
        {
            id: 'b1',
            kind: 'block',
            label: 'Двигатель',
            functional: {unit: 'px', rect: {x: 10, y: 20, width: 100, height: 40}},
            cinematic: {unit: '%', rect: {x: 10, y: 20, width: 50, height: 20}},
        },
    ])
    expect(result.texts).toEqual([
        {
            id: 'text1',
            text: 'Привод',
            fontSize: 18,
            color: '#123456',
            functional: result.elements[0]!.functional,
            cinematic: result.elements[0]!.cinematic,
        },
    ])
})
