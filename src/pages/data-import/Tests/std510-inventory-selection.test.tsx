import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {Std510InventorySelection} from '../ui/Std510InventorySelection'

test('позволяет выбрать несколько маршрутов и внемаршрутные измерения', async () => {
    const changeSlots = vi.fn<(slots: number[]) => void>()
    const changeUnrouted = vi.fn<(checked: boolean) => void>()
    render(
        <Std510InventorySelection
            device={{model: 'STD-510', serialNumber: 51034, programVersion: '1.2'}}
            routes={[
                {slot: 0, name: 'Насос', measuredPoints: 2, routeIdentitySha256: 'a'.repeat(64)},
                {
                    slot: 2,
                    name: 'Вентилятор',
                    measuredPoints: 1,
                    routeIdentitySha256: 'b'.repeat(64),
                },
            ]}
            unroutedPointCount={3}
            selectedSlots={[0]}
            includeUnrouted={false}
            onSlotsChange={changeSlots}
            onUnroutedChange={changeUnrouted}
        />,
    )
    expect(screen.getByText('51034')).toBeVisible()
    expect(screen.getByText('1.2')).toBeVisible()
    expect(screen.getAllByRole('checkbox')[0]).toHaveAccessibleName(/ВНЕ МАРШРУТА/)
    expect(screen.getByRole('checkbox', {name: /Вентилятор.*№ 2/})).toBeVisible()
    await userEvent.click(screen.getByRole('checkbox', {name: /Вентилятор/}))
    expect(changeSlots).toHaveBeenLastCalledWith([0, 2])
    await userEvent.click(screen.getByRole('checkbox', {name: /ВНЕ МАРШРУТА/}))
    expect(changeUnrouted).toHaveBeenLastCalledWith(true)
})
