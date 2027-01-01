import {Plus} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {SelectField} from '@/shared/ui/select-field'

import {useRouteCreation} from '../hooks/useRouteCreation'
import type {RouteNavigation} from '../hooks/useRouteProtection'
import type {RoutesPageModel} from '../hooks/useRoutes'
import type {LegacyCreationContext} from '../model/legacy-creation'
import type {MeasureRoute, RouteOption} from '../model/types'
import {creationTemplate} from '../utils/creation-template'
import {routeCreationFamily, routeFamilyLabel} from '../utils/route-legacy-actions'
import {measurementRouteOptions} from '../utils/route-selection'
import {EmptyRouteWorkspace} from './EmptyRouteWorkspace'
import {FulcrumSelector} from './FulcrumSelector'
import {RouteNavigationGuard} from './RouteNavigationGuard'
import {RouteActionButton} from './UnavailableRouteAction'

export function RouteCreation({
    uid,
    types,
    close,
    navigation,
    initialTypeId,
    onManualCreation,
    onEmptyManualCreated,
    page,
}: {
    uid: number
    types: RouteOption[]
    close: (id?: number) => void
    navigation: RouteNavigation
    initialTypeId?: number
    onManualCreation?: (context: LegacyCreationContext) => void
    onEmptyManualCreated?: (route: MeasureRoute) => void
    page?: RoutesPageModel
}) {
    const model = useRouteCreation(
        uid,
        types,
        navigation,
        close,
        initialTypeId,
        onManualCreation,
        onEmptyManualCreated,
    )
    const addingFirst = model.confirmation?.fulcrumNo !== undefined
    const addLabel = model.canCreateManualHeader ? 'Добавить функцию' : 'Добавить опору'
    const type = types.find((type) => type.id === model.typeId)
    const typeOptions = types
        .filter((type) => creationTemplate(type.name))
        .map((type) => ({value: String(type.id), label: type.name}))
    const routes = page?.routes.data ?? []
    const options = [
        ...measurementRouteOptions(routes, types),
        ...typeOptions
            .filter(({value}) => !routes.some((route) => String(route.routeTypeId) === value))
            .map(({value, label}) => ({value: `type:${value}`, label: `${label} · 0 функц.`})),
    ]
    const existingFamily =
        model.existing.length === 1 ? routeCreationFamily(model.existing[0]) : null
    const standard = (
        <Button
            variant="outline"
            size="sm"
            className="rounded-sm"
            disabled={!!model.reason || !!model.existing.length || model.saving || model.uncertain}
            onClick={model.requestCreate}
        >
            {model.saving ? 'Создание и проверка…' : 'Стандартный маршрут'}
        </Button>
    )
    const feedback = (
        <div className="flex flex-col gap-3 p-4">
            {model.existing.length ? (
                <DataState
                    title={
                        model.existing.length === 1
                            ? 'Маршрут этого вида уже существует.'
                            : 'Найдено несколько маршрутов этого вида. Выберите нужный в списке.'
                    }
                    action={
                        model.existing.length === 1 ? (
                            <Button onClick={() => close(model.existing[0]!.id)}>
                                Открыть существующий маршрут
                            </Button>
                        ) : undefined
                    }
                >
                    {existingFamily &&
                        `Прибор сохранённого маршрута: ${routeFamilyLabel(existingFamily)}.`}
                </DataState>
            ) : model.reason ? (
                <DataState
                    tone={model.loading ? 'loading' : model.failed ? 'error' : 'empty'}
                    title={model.reason}
                    action={
                        model.failed ? (
                            <Button variant="outline" onClick={() => void model.reload()}>
                                Повторить загрузку
                            </Button>
                        ) : undefined
                    }
                />
            ) : null}
            {model.reconcile && (
                <Button
                    variant="outline"
                    disabled={model.saving}
                    onClick={() => void model.reconcile?.()}
                >
                    Проверить результат создания
                </Button>
            )}
        </div>
    )
    const add = model.canManual && (
        <RouteActionButton
            variant={page ? 'ghost' : 'outline'}
            size={page ? 'icon-sm' : 'default'}
            aria-label={addLabel}
            title={addLabel}
            disabled={model.saving}
            onClick={() => void model.manualCreate()}
        >
            <Plus />
            {!page && addLabel}
        </RouteActionButton>
    )
    return (
        <div className="flex flex-col gap-0 lg:min-h-0 lg:flex-1">
            {page ? (
                <EmptyRouteWorkspace
                    page={page}
                    typeId={model.typeId}
                    options={options}
                    standard={standard}
                    selectorDisabled={model.selectorDisabled}
                    add={add}
                    addFunction={addLabel === 'Добавить функцию'}
                >
                    {feedback}
                </EmptyRouteWorkspace>
            ) : (
                <div className="mt-5 flex flex-col gap-5">
                    <div className="flex flex-col gap-2 text-sm">
                        <p>Агрегат: {model.aggregate?.name ?? `№${uid}`}</p>
                        <p>
                            Выбранный прибор:{' '}
                            {model.analyzer?.name ?? model.selected?.name ?? 'не выбран'}
                        </p>
                    </div>
                    <label className="grid max-w-100 gap-2 text-sm" htmlFor="new-route-type">
                        Вид маршрута
                        <SelectField
                            id="new-route-type"
                            aria-label="Вид маршрута"
                            value={model.typeId === undefined ? '' : String(model.typeId)}
                            onValueChange={model.selectType}
                            disabled={model.selectorDisabled}
                            options={typeOptions}
                        />
                    </label>
                    {feedback}
                    <div className="flex flex-wrap gap-3">
                        {standard}
                        {add}
                    </div>
                </div>
            )}
            <Dialog
                open={!!model.confirmation}
                onOpenChange={(open) => !open && model.cancelConfirmation()}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {addingFirst ? (
                                'Создать маршрут и добавить опору'
                            ) : (
                                <>Маршрут типа «{type?.name}» отсутствует. Создать?</>
                            )}
                        </DialogTitle>
                        <DialogDescription>
                            {addingFirst
                                ? 'Будет добавлена выбранная опора со всеми тремя направлениями.'
                                : 'Будет создан стандартный состав по конфигурации агрегата.'}
                        </DialogDescription>
                    </DialogHeader>
                    {addingFirst && (
                        <FulcrumSelector
                            id="first-route-fulcrum"
                            value={model.confirmation?.fulcrumNo ?? 0}
                            fulcrums={model.confirmation?.context.fulcrumNumbers ?? []}
                            adding
                            disabled={model.saving}
                            onChange={model.selectFirstFulcrum}
                            onBlur={() => {}}
                            invalid={false}
                            max={1000}
                        />
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={model.cancelConfirmation}>
                            Отмена
                        </Button>
                        <Button
                            disabled={
                                addingFirst &&
                                (!Number.isInteger(model.confirmation?.fulcrumNo) ||
                                    (model.confirmation?.fulcrumNo ?? 0) < 1 ||
                                    (model.confirmation?.fulcrumNo ?? 0) > 1000)
                            }
                            onClick={() => void model.create()}
                        >
                            {addingFirst ? 'Создать маршрут и добавить опору' : 'Создать'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <RouteNavigationGuard blocker={navigation.blocker} saving={model.saving} />
        </div>
    )
}
