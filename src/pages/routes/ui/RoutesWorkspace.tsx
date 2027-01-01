import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {SelectField} from '@/shared/ui/select-field'

import {CalculationRouteWorkspace} from '../devices/std510/ui/CalculationRouteWorkspace'
import type {RoutesPageModel} from '../hooks/useRoutes'
import type {MeasureRoute} from '../model/types'
import {measurementRouteOptions} from '../utils/route-selection'
import {RouteCreation} from './RouteCreation'
import {RouteEditor} from './RouteEditor'

export function RoutesWorkspace({model}: {model: RoutesPageModel}) {
    const [firstFunction, setFirstFunction] = useState<{
        uid: number
        routeId: number
        sessionId: symbol | null
    }>()
    function openCreatedRoute(route: MeasureRoute) {
        setFirstFunction({uid: route.uid, routeId: route.id, sessionId: model.sessionId})
        model.closeCreation(route.id)
    }
    const openFirstFunction =
        firstFunction?.uid === model.uid &&
        firstFunction?.routeId === model.route?.id &&
        firstFunction?.sessionId === model.sessionId
    return (
        <>
            {model.diagnostic && model.uid !== null ? (
                <CalculationRouteWorkspace key={model.uid} page={model} uid={model.uid} />
            ) : model.emptyContext && model.uid !== null ? (
                <RouteCreation
                    key={`${model.uid}:${model.creationTypeId ?? ''}`}
                    uid={model.uid}
                    types={model.types.data ?? []}
                    close={model.closeCreation}
                    navigation={model.routeNavigation}
                    initialTypeId={model.creationTypeId}
                    onManualCreation={model.openManualCreation}
                    onEmptyManualCreated={openCreatedRoute}
                    page={model}
                />
            ) : model.uid === null ? (
                <div className="mt-6">
                    <DataState title="Выберите агрегат">
                        Откройте рабочий агрегат в дереве оборудования, чтобы увидеть его маршруты.
                    </DataState>
                </div>
            ) : model.routes.isPending && !model.route ? (
                <div className="mt-6">
                    <DataState tone="loading" title="Загрузка маршрутов…" />
                </div>
            ) : model.routes.isError && !model.route ? (
                <div className="mt-6">
                    <DataState
                        tone="error"
                        title="Не удалось загрузить маршруты"
                        action={
                            <Button variant="outline" onClick={() => void model.routes.refetch()}>
                                Повторить загрузку
                            </Button>
                        }
                    >
                        Проверьте сетевое соединение и обновите данные.
                    </DataState>
                </div>
            ) : !model.route &&
              (model.selectedId === null || model.selectedId === -1) &&
              (model.types.isPending || model.types.isError || model.mainTypeIssue) ? (
                <div className="mt-6">
                    <DataState
                        tone={model.types.isPending ? 'loading' : 'error'}
                        title={
                            model.types.isPending
                                ? 'Загрузка маршрутов…'
                                : 'Не удалось определить основной маршрут'
                        }
                        action={
                            !model.types.isPending && (
                                <Button
                                    variant="outline"
                                    onClick={() => void model.types.refetch()}
                                >
                                    Повторить загрузку маршрутов
                                </Button>
                            )
                        }
                    >
                        {model.mainTypeIssue ||
                            (model.types.isError
                                ? 'Не удалось прочитать справочник видов маршрутов.'
                                : '')}
                    </DataState>
                </div>
            ) : !model.routes.data?.length && !model.route ? (
                <div className="mt-6">
                    <DataState title="Маршрутов пока нет">
                        У выбранного агрегата нет сохранённых измерительных маршрутов.
                    </DataState>
                </div>
            ) : (
                <>
                    {(model.routes.isError || model.unavailable) && (
                        <div className="mt-5">
                            <DataState
                                tone="partial"
                                title={
                                    model.unavailable
                                        ? 'Маршрут отсутствует в свежем списке'
                                        : 'Не удалось обновить маршруты'
                                }
                                action={
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => void model.routes.refetch()}
                                    >
                                        Обновить список
                                    </Button>
                                }
                            >
                                Маршрут остаётся открытым. Перед сохранением будут проверены
                                изменения в сохранённой версии.
                            </DataState>
                        </div>
                    )}
                    {(model.types.isError || model.channels.isError) && (
                        <div className="mt-4">
                            <DataState
                                tone="partial"
                                title="Часть справочных данных недоступна"
                                action={
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            void model.types.refetch()
                                            void model.channels.refetch()
                                        }}
                                    >
                                        Повторить загрузку справочников
                                    </Button>
                                }
                            >
                                Маршруты доступны. Названия маршрутов или настроенных каналов могут
                                не отображаться.
                            </DataState>
                        </div>
                    )}
                    {model.route ? (
                        <RouteEditor
                            key={`${model.uid}:${model.route.id}:${model.route.routeTypeId}`}
                            route={model.route}
                            page={model}
                            functionId={model.functionId}
                            onFirstFunctionOpened={
                                openFirstFunction ? () => setFirstFunction(undefined) : undefined
                            }
                            selectFunction={(id) =>
                                model.select('function', id === null ? '' : String(id))
                            }
                            channels={model.channels.data ?? []}
                        />
                    ) : (
                        <div className="mt-5">
                            <DataState
                                title={
                                    model.selectedId === null || model.selectedId === -1
                                        ? model.mainRoutes.length > 1
                                            ? 'Выберите основной маршрут'
                                            : 'Выберите маршрут'
                                        : 'Маршрут из ссылки не найден'
                                }
                                action={
                                    <SelectField
                                        aria-label="Маршрут агрегата"
                                        value=""
                                        placeholder="Выберите маршрут"
                                        onValueChange={(value) => model.select('route', value)}
                                        options={measurementRouteOptions(
                                            model.routes.data ?? [],
                                            model.types.data ?? [],
                                        )}
                                    />
                                }
                            >
                                Выберите маршрут из списка.
                            </DataState>
                        </div>
                    )}
                </>
            )}
        </>
    )
}
