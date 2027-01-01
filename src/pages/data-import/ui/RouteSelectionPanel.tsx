import {Plus} from 'lucide-react'
import {useId, useState} from 'react'

import {useHierarchyNames} from '@/entities/application-settings'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {SelectField} from '@/shared/ui/select-field'

import type {DataImportPageModel} from '../hooks/useDataImport'
import type {RouteTaskModel} from '../hooks/useRouteTask'
import {falconRouteNameSchema} from '../model/falcon-route-name'
import {FalconContourControls} from './FalconContourControls'
import {RouteTaskEntries} from './RouteTaskEntries'

export function RouteSelectionPanel({
    model,
    task,
}: {
    model: DataImportPageModel
    task: RouteTaskModel
}) {
    const {unit} = useHierarchyNames()
    const routeId = useId()
    const taskNameId = useId()
    const exchangeId = useId()
    const [addMode, setAddMode] = useState<'route' | 'contour'>('route')
    const addLabel = task.alreadyAdded ? 'Маршрут добавлен' : 'Добавить маршрут'
    const falconName =
        model.family === 'FALCON' && task.name.trim()
            ? falconRouteNameSchema.safeParse(task.name)
            : undefined
    const nameError =
        falconName?.success === false ? falconName.error.issues[0]?.message : undefined
    return (
        <section className="bg-surface min-w-0 rounded p-4" aria-label="Выбор маршрута">
            <h2 className="text-sm font-medium">Маршрут анализатора</h2>
            <div className="border-gray-10 mt-5 rounded border p-3">
                {model.uid !== null && model.selectedName && (
                    <p className="mb-3 text-sm wrap-break-word">
                        <span className="text-ink-muted mr-2">{unit}</span>
                        <span>{model.selectedName}</span>
                    </p>
                )}
                {model.family === 'FALCON' && (
                    <SegmentedControl
                        aria-label="Режим добавления"
                        value={addMode}
                        onValueChange={setAddMode}
                        options={[
                            {value: 'route', label: 'Маршрут'},
                            {value: 'contour', label: 'Контурная диаграмма'},
                        ]}
                        className="mb-3"
                    />
                )}
                {model.family === 'FALCON' && addMode === 'contour' ? (
                    <FalconContourControls
                        unitSelected={model.uid !== null}
                        entries={task.entries.flatMap((entry) =>
                            entry.kind === 'contour' && entry.uid === model.uid
                                ? [{mode: entry.mode, pointNo: entry.pointNo}]
                                : [],
                        )}
                        onAdd={(mode, pointNo) => {
                            task.addContour(mode, pointNo)
                            setAddMode('route')
                        }}
                    />
                ) : (
                    <>
                        <label htmlFor={routeId} className="grid gap-2 text-sm">
                            <span className="font-medium">Тип маршрута агрегата</span>
                            <SelectField
                                id={routeId}
                                aria-label="Тип маршрута агрегата"
                                className="w-full min-w-0"
                                value={String(model.route?.id ?? '')}
                                disabled={
                                    model.uid === null ||
                                    model.routesLoading ||
                                    model.routesError ||
                                    !model.routes.length
                                }
                                onValueChange={task.changeRoute}
                                options={model.routeOptions}
                            />
                        </label>
                        <div className="mt-3 space-y-3">
                            {model.uid === null ? (
                                <DataState title="Выберите агрегат в дереве" />
                            ) : model.routesLoading ? (
                                <DataState tone="loading" title="Загрузка маршрутов…" />
                            ) : model.routesError ? (
                                <DataState tone="error" title="Не удалось загрузить маршруты" />
                            ) : !model.routes.length ? (
                                <DataState title="У агрегата нет сохранённых маршрутов">
                                    Создайте маршрут в разделе «Маршруты».
                                </DataState>
                            ) : model.routeTypesError ? (
                                <DataState tone="partial" title="Названия типов недоступны">
                                    <Button
                                        variant="link"
                                        size="sm"
                                        onClick={model.retryRouteTypes}
                                    >
                                        Повторить загрузку типов
                                    </Button>
                                </DataState>
                            ) : null}
                            <Button
                                size="sm"
                                disabled={!task.canAdd}
                                onClick={task.add}
                                aria-label={addLabel}
                                title={addLabel}
                            >
                                <Plus aria-hidden="true" />
                                {addLabel}
                            </Button>
                            {model.family === 'STD500' &&
                                task.entries.length === 1 &&
                                !task.alreadyAdded && (
                                    <p className="text-ink-muted text-xs">
                                        Удалите добавленный маршрут, чтобы выбрать другой.
                                    </p>
                                )}
                        </div>
                    </>
                )}
            </div>
            <RouteTaskEntries
                task={task}
                selectedId={
                    task.editingId ?? (model.hasRouteReception ? task.selected?.id : undefined)
                }
            />
            {model.family === 'STD500' && task.entries.length > 1 && (
                <p className="text-ink-muted mt-2 text-xs">
                    Для отправки в СТД-500 оставьте в составе один маршрут.
                </p>
            )}
            {model.family === 'FALCON' &&
                task.entries.length > 1 &&
                task.entries.some((entry) => entry.kind !== 'contour') && (
                    <label htmlFor={exchangeId} className="mt-4 grid gap-2 text-sm">
                        <span>Маршрут для приёма</span>
                        <SelectField
                            id={exchangeId}
                            value={task.selected?.id ?? ''}
                            onValueChange={task.selectExchangeRoute}
                            options={[
                                {value: '', label: 'Выберите маршрут'},
                                ...task.entries
                                    .filter((entry) => entry.kind !== 'contour')
                                    .map((entry) => ({
                                        value: entry.id,
                                        label: `${entry.unitName} · ${entry.routeName}`,
                                    })),
                            ]}
                        />
                    </label>
                )}
            <label htmlFor={taskNameId} className="mt-4 grid gap-2 text-sm">
                <span>Название маршрута анализатора</span>
                <Input
                    id={taskNameId}
                    {...task.nameField}
                    required={model.family === 'FALCON' || model.family === 'STD510'}
                    aria-invalid={nameError ? true : undefined}
                    aria-describedby={nameError ? taskNameId + '-error' : undefined}
                    className="text-sm"
                />
            </label>
            {nameError && (
                <p id={taskNameId + '-error'} className="text-ink-muted mt-1 text-xs">
                    {nameError}
                </p>
            )}
        </section>
    )
}
