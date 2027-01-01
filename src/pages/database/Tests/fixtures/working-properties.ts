export const workingPropertiesUnit = {
    id: 12,
    name: 'Установка',
    deleted_at: null,
    blocks: [
        {id: 'a', name: 'Двигатель', first_shaft: '1', first_fulcrum: '1', blockNumber: '1'},
        {
            id: 'b',
            name: 'Насос',
            first_shaft: '2',
            first_fulcrum: '2',
            blockNumber: '2',
            maintenancePeriod: '9000',
            type: {value: 'pump', label: 'Насос'},
            foMin: 20,
            foMax: 30,
            maxSpeed: 5,
        },
    ],
    shafts: [
        {id: 's1', name: 'Вход', block: 'a', number: '1', sfMode: 1},
        {
            id: 's2',
            name: 'Выход',
            block: 'b',
            number: '2',
            calculationMode: 'without_supports',
            sfMode: 0,
            drivingShaft: null,
            transmission: null,
        },
    ],
    transmissions: [
        {
            id: 't',
            block: 'b',
            type: 'sleeve',
            name: 'Муфта',
            master: '',
            slave: '',
            ratio: '1',
            transmissionRatio: 'by_teeth',
        },
    ],
    fulcrums: [
        {id: 'f1', name: 'Первая', shaft: 's1', block: 'a', number: 1},
        {
            id: 'f2',
            name: 'Задняя',
            shaft: 's2',
            number: 2,
            verticalSensitivity: '1',
            horizontalSensitivity: '2',
            axialSensitivity: '3',
        },
    ],
    bearings: [{id: 'p', fulcrum: 'f2'}],
    possible_defects: [{id: 'd', block: 'a', fulcrumIds: ['f2', 'f1']}],
}

export const workingUnitWithWheel = {
    ...workingPropertiesUnit,
    supplements: [{id: 'w', type: 'wheel', shaft: 's2', nblades: '8'}],
}
