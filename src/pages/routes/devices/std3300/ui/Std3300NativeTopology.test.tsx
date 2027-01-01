import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'

import {parseRoutes} from '../../../api/parsers'
import {wireRoute} from '../../../Tests/fixtures'
import {std3300NativeEditor, type Std3300NativeRoute} from '../api/std3300-native-editor'
import {nativeTopologyRepository} from '../api/std3300-native-topology'
import {Std3300NativeTopology} from './Std3300NativeTopology'

afterEach(() => {
    vi.restoreAllMocks()
    useSessionStore.getState().clearSession()
})

function setup(operation: 'Add' | 'Remove') {
    const slots = Array.from({length: 32}, (_, slot) => ({
        slot,
        typeId: operation === 'Remove' && slot === 0 ? 1 : 0,
        channelMask: 1,
        dimension: operation === 'Remove' && slot === 0 ? 102 : 0,
        flags: 0,
        paramsRaw:
            operation === 'Remove' && slot === 0 ? [1073741824, 1148846080, 0, 0] : [0, 0, 0, 0],
        levelsRaw: [0, 0],
    }))
    const base: Std3300NativeRoute = {
        uid: 12,
        id: 8,
        routeTypeId: 17,
        name: 'Обход',
        routeContractVersion: 12,
        targetDeviceTypeCode: 18,
        deviceSnapshot: {deviceType: 'STD3300'},
        std3300Editor: {usedChannels: 1},
        items: [
            {
                id: 91,
                tagAddr: '91',
                deviceId: 7,
                devicePath: '0/1',
                enabled: true,
                sortOrder: 0,
                measurementConfig: {
                    deviceType: 'STD3300',
                    inputKind: 'Signal',
                    std3300Parameters: slots,
                },
                std3300ParameterBlockSha256: 'A'.repeat(64),
                std3300SourceSemanticEmpty: operation === 'Add',
                std3300SemanticScalarTopologyAddSupported: true,
                std3300SemanticScalarTopologyRemoveSupported: operation === 'Remove',
                std3300SemanticScalarRecognitionStatus: 'FullyRecognizedEditable',
                std3300SemanticScalars:
                    operation === 'Add'
                        ? []
                        : [
                              {
                                  ordinal: 0,
                                  nativeStartSlot: 0,
                                  nativeSlotCount: 1,
                                  mode: 'WaveRms',
                                  modeEditable: false,
                                  units: 'Speed',
                                  unitsEditable: true,
                                  filterFrequency: 2,
                                  filterFrequencyEditable: true,
                                  upperFrequency: 1000,
                                  upperFrequencyEditable: true,
                              },
                          ],
            },
        ],
    }
    const route = parseRoutes([{...wireRoute, deviceSnapshot: base.deviceSnapshot}], 12)[0]!
    vi.spyOn(nativeTopologyRepository, 'capabilities').mockResolvedValue(true)
    vi.spyOn(std3300NativeEditor, 'read').mockResolvedValue(base)
    const apply = vi.spyOn(nativeTopologyRepository, 'apply').mockResolvedValue(base)
    const changed = vi.fn<() => void>()
    useSessionStore
        .getState()
        .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
    const user = userEvent.setup()
    const host = render(<div />)
    const toolbarSlot = host.container.querySelector('div')!
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Std3300NativeTopology
                route={route}
                itemId={91}
                toolbarSlot={toolbarSlot}
                ordinal={operation === 'Remove' ? 0 : undefined}
                disabled={false}
                onActiveChange={() => {}}
                onChanged={changed}
            />
        </QueryClientProvider>,
    )
    return {apply, changed, toolbar: within(toolbarSlot), user}
}

test('добавляет нативный скаляр после подтверждения с выбранной частотой диапазона', async () => {
    const {user, toolbar, apply, changed} = setup('Add')
    const button = await toolbar.findByRole('button', {name: 'Добавить нативный скаляр'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)

    const dialog = within(screen.getByRole('dialog', {name: 'Добавить нативный скаляр'}))
    const lower = dialog.getByRole('combobox', {name: 'Нижняя частота диапазона'})
    const upper = dialog.getByRole('combobox', {name: 'Верхняя частота диапазона'})
    expect(lower).toHaveTextContent(/^2 Гц$/)
    expect(upper).toHaveTextContent(/^1000 Гц$/)
    await user.click(lower)
    await user.click(screen.getByRole('option', {name: '5 Гц'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр изменения'}))

    expect(apply).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', {name: 'Подтвердить'}))
    await waitFor(() => expect(changed).toHaveBeenCalledOnce())
    expect(apply).toHaveBeenCalledWith(
        expect.objectContaining({
            itemId: 91,
            command: expect.objectContaining({operation: 'Add', filterFrequency: 5}),
        }),
        expect.any(Function),
    )
})

test('удаляет нативный скаляр после отдельного подтверждения', async () => {
    const {user, toolbar, apply, changed} = setup('Remove')
    const button = await toolbar.findByRole('button', {name: 'Удалить нативный скаляр'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)

    expect(apply).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', {name: 'Подтвердить'}))
    await waitFor(() => expect(changed).toHaveBeenCalledOnce())
    expect(apply).toHaveBeenCalledWith(
        expect.objectContaining({
            itemId: 91,
            command: expect.objectContaining({operation: 'Remove'}),
        }),
        expect.any(Function),
    )
})
