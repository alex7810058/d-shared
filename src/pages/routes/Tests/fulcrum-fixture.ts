// Структура ответа unit.getList, предоставленного пользователем для агрегата 1356.
export const unitWithoutNumbers = {
    id: 1356,
    blocks: [{id: 'fsp03d_block_1', first_fulcrum: '1'}],
    shafts: [{id: 'fsp03d_shaft_1', block: 'fsp03d_block_1'}, {id: '__fp__'}],
    fulcrums: [
        {id: 'fsp03d_f1', shaft: 'fsp03d_shaft_1'},
        {id: 'fsp03d_f2', shaft: 'fsp03d_shaft_1'},
    ],
}

/** Создаёт тестовую конфигурацию агрегата с явными номерами опор. */
export function unitWithNumbers(id: number, numbers: number[]) {
    return {
        id,
        blocks: [{id: 'block', first_fulcrum: '1'}],
        shafts: [{id: 'shaft', block: 'block'}],
        fulcrums: numbers.map((number, index) => ({
            id: `fulcrum-${index}`,
            shaft: 'shaft',
            number,
        })),
    }
}
