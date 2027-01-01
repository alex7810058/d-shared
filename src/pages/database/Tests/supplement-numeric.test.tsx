import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {expect, test} from 'vitest'

import {SupplementFields} from '../ui/common/SupplementFields'
import {changeSupplementType, supplementError} from '../utils/supplement'
import type {DraftItem} from '../utils/utils'
function Form({type}: {type: string}) {
    const [item, setItem] = useState<DraftItem>({
        id: 's',
        type,
        nblades: '0',
        count: '0',
        npoles: '0',
        nlamels: '0',
        nsticks: '0',
    })
    return (
        <SupplementFields
            item={item}
            change={(key, value) => setItem((current) => ({...current, [key]: value}))}
        />
    )
}
test.each([
    ['wheel', 'Количество рабочих тел'],
    ['hammers', 'Количество рабочих тел'],
    ['anchor', 'Число щеток'],
    ['anchor', 'Число пазов статора'],
    ['anchor', 'Число стержней белки'],
])('поле %s %s принимает числа и отклоняет буквы и вставку букв', async (type, label) => {
    const user = userEvent.setup()
    render(<Form type={type!} />)
    const input = screen.getByRole('spinbutton', {name: label})
    await user.clear(input)
    await user.type(input, '12abc')
    expect(input).toHaveValue(12)
    await user.click(input)
    await user.paste('abc')
    expect(input).toHaveValue(12)
})

test('общее число рабочих тел и включительные границы полей CSupplDlg', () => {
    const wheel = {id: 'w', type: 'wheel', nblades: '-100', nsticks: '0', nlamels: '5000'}
    const hammer = changeSupplementType(wheel, 'hammers', 'pump')
    const anchor = changeSupplementType(hammer, 'anchor', 'motor-ds')
    expect(anchor).toMatchObject({kind: 'dc', npoles: '-100'})
    for (const record of [wheel, hammer, anchor]) expect(supplementError(record)).toBeUndefined()
    expect(supplementError({...anchor, npoles: '255', nsticks: '5000'})).toBeUndefined()
    for (const field of [
        {npoles: '256'},
        {npoles: '-101'},
        {nsticks: '-1'},
        {nlamels: '5001'},
        {npoles: '1.2'},
        {nsticks: ''},
    ])
        expect(supplementError({...anchor, ...field})).toBeTruthy()
})
