import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {beforeEach, expect, test, vi} from 'vitest'

import type {EmptyRouteDevicePlan} from '../api/empty-route-device-repository'
import type {RoutesPageModel} from '../hooks/useRoutes'
import type {MeasureRoute} from '../model/types'
import {AnalyzerMismatchDialogs} from './AnalyzerMismatchDialogs'

const model = vi.hoisted(() => ({
    busy: false,
    applying: false,
    plan: null as
        | null
        | EmptyRouteDevicePlan
        | {
              sourceItemCount: number
              plannedItemCount: number
              removedItemIds: number[]
              changedItems: {id: number; changedFields: string[]}[]
              warnings: string[]
              removedHeaderFields: string[]
              plannedMeasureRoute: {items: unknown[]}
          },
    recovery: null as EmptyRouteDevicePlan | null,
    cancel: vi.fn<() => void>(),
    preview: vi.fn<(target: number) => void>(),
    finish: vi.fn<(verify?: boolean) => void>(),
}))
vi.mock('../hooks/useRouteConversion', () => ({useRouteConversion: () => model}))
vi.mock('./RouteNavigationGuard', () => ({RouteNavigationGuard: () => null}))
const onOpenRoute = vi.fn<() => void>()

beforeEach(() => {
    vi.clearAllMocks()
    model.plan = null
    model.recovery = null
    model.applying = false
})

function open(
    target: 16 | 18 | 21 | 22 | null = 22,
    undefinedSource = false,
    route = {raw: {}, items: []} as unknown as MeasureRoute,
    options?: {recoveryOnly?: boolean},
) {
    render(
        <AnalyzerMismatchDialogs
            {...options}
            current="СТД-510"
            saved="Falcon"
            target={target}
            undefinedSource={undefinedSource}
            route={route}
            page={{routeNavigation: {}} as RoutesPageModel}
            onOpenRoute={onOpenRoute}
        />,
    )
}

test('ответ Да запрашивает предпросмотр для выбранного прибора', async () => {
    open()
    await userEvent.click(screen.getByRole('button', {name: 'Да'}))
    expect(model.preview).toHaveBeenCalledWith(22)
    expect(model.finish).not.toHaveBeenCalled()
})

test('предупреждает о расширении до подтверждения смены пустого маршрута', () => {
    const route = {raw: {deviceExtension: {kind: 'STD3300'}}, items: []} as unknown as MeasureRoute
    open(21, false, route)
    expect(screen.getByRole('dialog')).toHaveTextContent(
        'маршрут будет доступен только для просмотра',
    )
    expect(screen.getByRole('button', {name: 'Да'})).toBeEnabled()
})

test('отказ разрешает правку после явного открытия и без запроса пересчёта', async () => {
    open()
    await userEvent.click(screen.getByRole('button', {name: 'Нет'}))
    expect(screen.getByRole('dialog', {name: 'Открытие маршрута'})).toBeVisible()
    expect(onOpenRoute).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', {name: 'Открыть маршрут'}))
    expect(onOpenRoute).toHaveBeenCalledOnce()
    expect(model.preview).not.toHaveBeenCalled()
    expect(model.finish).not.toHaveBeenCalled()
})

test('закрытие предупреждения равнозначно отказу от пересчёта', async () => {
    open()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog', {name: 'Открытие маршрута'})).toBeVisible()
    await userEvent.click(screen.getByRole('button', {name: 'Открыть маршрут'}))
    expect(onOpenRoute).toHaveBeenCalledOnce()
})

test('крестик предупреждения открывает тот же сценарий, что и отказ', async () => {
    open()
    await userEvent.click(screen.getByRole('button', {name: 'Закрыть'}))
    expect(screen.getByRole('dialog', {name: 'Открытие маршрута'})).toBeVisible()
    await userEvent.click(screen.getByRole('button', {name: 'Открыть маршрут'}))
    expect(onOpenRoute).toHaveBeenCalledOnce()
})

test('предпросмотр требует отдельного подтверждения записи', async () => {
    model.plan = {
        sourceItemCount: 3,
        plannedItemCount: 1,
        removedItemIds: [2, 3],
        changedItems: [{id: 1, changedFields: ['upperFreq']}],
        warnings: ['Проверьте частоту'],
        removedHeaderFields: [],
        plannedMeasureRoute: {items: []},
    }
    open()
    expect(screen.getByRole('dialog')).toHaveTextContent('Было функций 3, останется 1')
    expect(screen.getByRole('dialog')).toHaveTextContent('Верхняя частота')
    expect(screen.getByRole('dialog')).toHaveTextContent('Проверьте частоту')
    await userEvent.click(screen.getByRole('button', {name: 'Пересчитать маршрут'}))
    expect(model.finish).toHaveBeenCalledWith()
})

test('для неопределённого источника предлагает предпросмотр выбранного прибора', async () => {
    open(16, true)
    expect(screen.getByRole('dialog', {name: 'Прибор маршрута не определён'})).toBeVisible()
    await userEvent.click(screen.getByRole('button', {name: 'Да'}))
    expect(model.preview).toHaveBeenCalledWith(16)
})

test('пустой заголовок подтверждает смену прибора без создания нового маршрута', async () => {
    model.plan = {kind: 'empty-header', base: {} as MeasureRoute, targetDeviceTypeCode: 18}
    open(18)
    expect(screen.getByRole('dialog', {name: 'Подтвердите смену прибора маршрута'})).toBeVisible()
    expect(screen.getByText(/когда появятся настройки СТД-3300/)).toBeVisible()
    await userEvent.click(screen.getByRole('button', {name: 'Сменить прибор маршрута'}))
    expect(model.finish).toHaveBeenCalledWith()
})

test('до смены пустого заголовка на СТД-500 предупреждает о сохранённом расширении', () => {
    const route = {
        raw: {
            targetDeviceTypeCode: 18,
            deviceExtension: {kind: 'STD3300', contractVersion: 1, config: {usedChannels: 1}},
        },
        items: [],
    } as unknown as MeasureRoute
    model.plan = {kind: 'empty-header', base: route, targetDeviceTypeCode: 21}
    open(21, false, route)

    expect(
        screen.getByRole('dialog', {name: 'Подтвердите смену прибора маршрута'}),
    ).toHaveTextContent(
        'Настройки СТД-3300 сохранятся. После смены прибора маршрут будет доступен только для просмотра.',
    )
    expect(model.finish).not.toHaveBeenCalled()
})

test('при возврате к совпадающему прибору открывает только сверку прежней записи', async () => {
    model.recovery = {kind: 'empty-header', base: {} as MeasureRoute, targetDeviceTypeCode: 18}
    open(22, false, undefined, {recoveryOnly: true})
    expect(screen.getByRole('dialog', {name: 'Проверьте результат пересчёта'})).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Да'})).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', {name: 'Проверить сохранение'}))
    expect(model.finish).toHaveBeenCalledWith(true)
    expect(model.preview).not.toHaveBeenCalled()
})

test('во время записи предлагает дождаться ответа без повторной проверки', () => {
    model.applying = true
    open(22, false, undefined, {recoveryOnly: true})
    expect(screen.getByRole('dialog', {name: 'Выполняется пересчёт маршрута'})).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Проверить сохранение'})).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Да'})).not.toBeInTheDocument()
})

test('передаёт код СТД-3300 для непустого маршрута с архивируемым снимком', async () => {
    open(18, false, {raw: {deviceSnapshot: {}}, items: [{}]} as unknown as MeasureRoute)
    await userEvent.click(screen.getByRole('button', {name: 'Да'}))
    expect(model.preview).toHaveBeenCalledWith(18)
})
