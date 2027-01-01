import {screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {expect, test, vi} from 'vitest'

import {apiMethods} from '@/shared/api'

import {
    openStd500,
    requests,
    respondToSave,
    respondToExactWorkingBase,
    respondWith,
    savedEditorRoute,
    setStoredRoutes,
    type WireEditorRoute,
} from '../../../Tests/editor-flow-fixture'

test('приведение функций к СТД-500 недоступно для уже соответствующего маршрута', async () => {
    await openStd500()
    const button = screen.getByRole('button', {name: 'Привести маршрут к выбранному прибору'})
    expect(button).toBeDisabled()
    await userEvent.click(button)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
        requests.filter((row) => row.method === apiMethods.std500RouteEditorMutationRequest),
    ).toHaveLength(0)
})

test('отдельная кнопка очистки по частоте отсутствует', async () => {
    await openStd500()
    expect(
        screen.queryByRole('button', {name: 'Очистить маршрут по частоте'}),
    ).not.toBeInTheDocument()
})

test('загрузка из рабочей базы подтверждает замену и сразу сохраняет полученный состав', async () => {
    setStoredRoutes([savedEditorRoute, {...savedEditorRoute, id: 9, name: 'Источник'}])
    respondWith((route) => ({...route, name: 'Загруженный состав'}))
    await openStd500()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'}))
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/чернов/i)
    expect(screen.getByRole('dialog')).toHaveTextContent(/сохранён сразу после подтверждения/)
    await user.click(await screen.findByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Насос'}))
    await user.click(await screen.findByRole('combobox', {name: 'Маршрут источника'}))
    await user.click(await screen.findByRole('option', {name: /Основной.*функц/}))
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
        requests.find((row) => row.method === apiMethods.std500RouteEditorMutationRequest)?.data,
    ).toMatchObject({
        mutation: {
            action: 'working-base-replace',
            sourceUid: 12,
            sourceMeasureRouteId: 9,
            fulcrumNumbers: [1],
            outOfRangeConfirmed: false,
        },
    })
    expect(requests.filter((row) => row.method === apiMethods.std500RouteSaveRequest)).toHaveLength(
        1,
    )
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(
        requests.find((row) => row.method === apiMethods.std500RouteSaveRequest)?.data,
    ).toMatchObject({measureRoute: {name: 'Загруженный состав'}})
})

test('требует отдельного подтверждения опор источника вне диапазона агрегата', async () => {
    const source = structuredClone(savedEditorRoute)
    source.id = 9
    source.name = 'Источник вне диапазона'
    source.items = source.items.map((item) => ({
        ...item,
        measurementConfig: {standard: {...item.measurementConfig.standard, fulcrumNo: 2}},
    }))
    setStoredRoutes([savedEditorRoute, source])
    await openStd500()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'}))
    await user.click(await screen.findByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Насос'}))
    await user.click(await screen.findByRole('combobox', {name: 'Маршрут источника'}))
    await user.click(await screen.findByRole('option', {name: /Основной.*функц/}))
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут'}))
    const confirm = await screen.findByRole('checkbox', {
        name: /Продолжить загрузку функций опор 2/,
    })
    const apply = screen.getByRole('button', {name: 'Применить'})
    expect(apply).toBeDisabled()
    await user.click(confirm)
    await user.click(apply)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
        requests.find((row) => row.method === apiMethods.std500RouteEditorMutationRequest)?.data,
    ).toMatchObject({mutation: {action: 'working-base-replace', outOfRangeConfirmed: true}})
})

test('ошибка записи рабочей базы оставляет окно и состав без автоматического повтора', async () => {
    setStoredRoutes([savedEditorRoute, {...savedEditorRoute, id: 9, name: 'Источник'}])
    respondWith((route) => ({...route, name: 'Полученный маршрут'}))
    respondToSave(() => {
        throw new Error('Связь прервана')
    })
    await openStd500()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'}))
    await user.click(await screen.findByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Насос'}))
    await user.click(await screen.findByRole('combobox', {name: 'Маршрут источника'}))
    await user.click(await screen.findByRole('option', {name: /Основной.*функц/}))
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут'}))
    await screen.findByText(/Сохранение не подтверждено/)
    await waitFor(() => expect(screen.getByRole('button', {name: 'Отмена'})).toBeEnabled())
    expect(screen.getByRole('dialog', {name: 'Загрузить маршрут из рабочей базы'})).toBeVisible()
    expect(screen.getByRole('button', {name: 'Загрузить маршрут'})).toBeDisabled()
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(screen.getByRole('button', {name: 'Отменить изменения'})).toBeEnabled()
    expect(
        requests.find((row) => row.method === apiMethods.std500RouteSaveRequest)?.data,
    ).toMatchObject({measureRoute: {name: 'Полученный маршрут'}})
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(requests.filter((row) => row.method === apiMethods.std500RouteSaveRequest)).toHaveLength(
        1,
    )
})

test('старый API сохраняет только совместимые маршруты СТД-500', async () => {
    const showError = vi.spyOn(toast, 'error')
    const source = {
        ...savedEditorRoute,
        id: 9,
        name: 'Чужой маршрут',
        targetDeviceTypeCode: 16,
        items: [
            {
                ...savedEditorRoute.items[0]!,
                measurementConfig: {
                    standard: {
                        ...savedEditorRoute.items[0]!.measurementConfig.standard,
                        deviceType: 'Falcon',
                        legacyDeviceTypeField: 16,
                        mode: 'Ordinary',
                    },
                },
            },
        ],
    } as unknown as WireEditorRoute
    setStoredRoutes([savedEditorRoute, source])
    await openStd500()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'}))
    await user.click(await screen.findByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Насос'}))
    await user.click(await screen.findByRole('combobox', {name: 'Маршрут источника'}))
    await user.click(await screen.findByRole('option', {name: /Основной.*Falcon/i}))
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут'}))
    await waitFor(() =>
        expect(showError).toHaveBeenCalledWith(
            expect.stringContaining('Сохранение исходного состава пока недоступно на сервере.'),
        ),
    )
    expect(
        requests.filter(
            ({method}) =>
                method === apiMethods.std500RouteEditorMutationRequest ||
                method === apiMethods.std500RouteSaveRequest,
        ),
    ).toHaveLength(0)
})

test('загрузка чужого режима сохраняет функции как в Legacy через подтверждённый API', async () => {
    const target = {...savedEditorRoute, targetDeviceTypeCode: 21}
    const source = {
        ...savedEditorRoute,
        id: 9,
        name: 'Чужой маршрут',
        targetDeviceTypeCode: 16,
        items: [
            {
                ...savedEditorRoute.items[0]!,
                id: 91,
                measurementConfig: {
                    standard: {
                        ...savedEditorRoute.items[0]!.measurementConfig.standard,
                        deviceType: 'Falcon',
                        inputKind: 'Scalar',
                        mode: 'Bearing',
                        legacyComment: 'оставить как есть',
                    },
                },
            },
        ],
    } as unknown as WireEditorRoute
    const items = source.items.map(({id: _id, ...item}) => item)
    const preview = {
        contractVersion: 1,
        sourceUid: 12,
        sourceRouteId: 9,
        targetUid: 12,
        targetRouteId: 8,
        routeTypeId: 17,
        targetDeviceTypeCode: 21,
        previewSha256: 'A'.repeat(64),
        expectedItems: items,
        outOfRangeFulcrums: [],
        sourceItemCount: 1,
        targetItemCount: target.items.length,
        readOnly: true,
        databaseWritePerformed: false,
    }
    setStoredRoutes([target, source])
    respondToExactWorkingBase((method) => {
        if (method === apiMethods.applyStd500WorkingBaseRoute) {
            setStoredRoutes([{...target, items: items.map((item) => ({...item, id: 200}))}, source])
            return {...preview, readOnly: false, databaseWritePerformed: true}
        }
        return preview
    })
    await openStd500()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'}))
    await user.click(await screen.findByRole('button', {name: 'Агрегат источника'}))
    await user.click(await screen.findByRole('option', {name: 'Насос'}))
    await user.click(await screen.findByRole('combobox', {name: 'Маршрут источника'}))
    await user.click(await screen.findByRole('option', {name: /Основной.*Falcon/i}))
    await user.click(screen.getByRole('button', {name: 'Загрузить маршрут'}))
    await waitFor(() => {
        expect(
            requests.find(({method}) => method === apiMethods.applyStd500WorkingBaseRoute)?.data,
        ).toMatchObject({
            sourceUid: 12,
            sourceRouteId: 9,
            targetUid: 12,
            targetRouteId: 8,
            expectedPreviewSha256: 'A'.repeat(64),
        })
    })
    expect(
        requests.filter(({method}) => method === apiMethods.std500RouteSaveRequest),
    ).toHaveLength(0)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const reload = screen.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'})
    expect(reload).toBeEnabled()
    await user.click(reload)
    expect(screen.getByRole('dialog', {name: 'Загрузить маршрут из рабочей базы'})).toBeVisible()
})
