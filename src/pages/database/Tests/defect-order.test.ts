import {expect, test} from 'vitest'

import {insertDefects, moveDefect} from '../ui/defects/defect-order'

test('вставляет новые дефекты после выбранного или в конец', () => {
    const source = [{id: 'a'}, {id: 'x'}, {id: 'b'}]
    expect(insertDefects(source, [{id: 'n'}, {id: 'm'}], 'a').map((x) => x.id)).toEqual([
        'a',
        'n',
        'm',
        'x',
        'b',
    ])
    expect(insertDefects(source, [{id: 'n'}], undefined).map((x) => x.id)).toEqual([
        'a',
        'x',
        'b',
        'n',
    ])
})

test('перемещает дефект до или после цели, сохраняя прочие элементы', () => {
    const source = [{id: 'a'}, {id: 'x'}, {id: 'b'}, {id: 'c'}]
    expect(moveDefect(source, 'c', 'a', false).map((x) => x.id)).toEqual(['c', 'a', 'x', 'b'])
    expect(moveDefect(source, 'a', 'b', true).map((x) => x.id)).toEqual(['x', 'b', 'a', 'c'])
    expect(moveDefect(source, 'a', 'missing', false)).toEqual(source)
})
