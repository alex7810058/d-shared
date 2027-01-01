import {SlidersHorizontal} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {Input} from '@/shared/ui/input'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {SelectField} from '@/shared/ui/select-field'

import type {DataImportPageModel} from '../hooks/useDataImport'
import {useImportFiles} from '../hooks/useImportFiles'

function ImportFiles() {
    const {register, files} = useImportFiles()
    return (
        <div className="mt-5 space-y-4">
            <p className="text-ink-muted text-sm leading-5">
                Приборные файлы требуют адаптера формата и метаданных измерения.
            </p>
            <label htmlFor="import-files" className="block space-y-2 text-sm">
                <span className="block font-medium">Файлы прибора</span>
                <Input
                    id="import-files"
                    type="file"
                    multiple
                    {...register('files')}
                    className="border-stroke file:bg-gray-5 block w-full rounded border p-1 text-sm file:mr-3 file:rounded file:border-0 file:px-3 file:py-0 file:text-sm file:font-medium"
                />
            </label>
            {files.length > 0 && (
                <div className="border-gray-10 rounded border p-3 text-xs">
                    <p className="mb-2 font-medium">
                        Выбрано файлов: {files.length}. Измерения ещё не прочитаны.
                    </p>
                    <ScrollArea className="max-h-36 min-h-0" orientation="vertical">
                        <ul className="space-y-1">
                            {files.map((file, index) => (
                                <li key={index} className="flex justify-between gap-3">
                                    <span className="truncate">{file.name}</span>
                                    <span className="shrink-0">{file.size} КБ</span>
                                </li>
                            ))}
                        </ul>
                    </ScrollArea>
                </div>
            )}
            <DataState title="Файловый приём пока недоступен">
                Выбор файлов показывает только их состав. Чтение и сохранение измерений не
                выполняются.
            </DataState>
        </div>
    )
}

export function ReceptionSettings({model}: {model: DataImportPageModel}) {
    return (
        <div className="bg-surface min-w-0 rounded p-4">
            <div className="space-y-4">
                <label
                    htmlFor="import-source"
                    className="grid items-center gap-2 text-sm sm:grid-cols-[100px_minmax(0,1fr)]"
                >
                    <span>Данные</span>
                    <SelectField
                        id="import-source"
                        aria-label="Данные"
                        className="border-stroke bg-surface w-full min-w-0"
                        value={model.source}
                        onValueChange={(value) => model.update('source', value)}
                        options={[
                            {value: 'device', label: 'Прибор'},
                            {value: 'files', label: 'Файлы'},
                        ]}
                    />
                </label>
                <div className="grid gap-2 text-sm sm:grid-cols-[100px_minmax(0,1fr)]">
                    <span>Оборудование</span>
                    <span className="font-medium">{model.selectedName ?? 'Не выбрано'}</span>
                </div>
                {model.source === 'device' ? (
                    <>
                        <label
                            htmlFor="import-route"
                            className="grid items-center gap-2 text-sm sm:grid-cols-[100px_minmax(0,1fr)]"
                        >
                            <span>Маршрут</span>
                            <SelectField
                                id="import-route"
                                aria-label="Маршрут"
                                disabled={
                                    model.uid === null || model.routesLoading || model.routesError
                                }
                                className="border-stroke bg-surface w-full min-w-0"
                                value={String(model.route?.id ?? '')}
                                onValueChange={(value) => model.update('route', value)}
                                options={
                                    model.routesLoading
                                        ? [{value: '', label: 'Загрузка маршрутов…'}]
                                        : model.routeOptions
                                }
                            />
                        </label>
                        {model.routeTypesError && (
                            <Button variant="link" size="sm" onClick={model.retryRouteTypes}>
                                Повторить загрузку типов
                            </Button>
                        )}
                        {model.uid !== null &&
                            !model.routesLoading &&
                            !model.routesError &&
                            !model.routes.length && (
                                <p className="text-ink-muted text-xs">
                                    У агрегата нет сохранённых измерительных маршрутов.
                                </p>
                            )}
                        <div className="border-gray-10 mt-4 border-t pt-3">
                            <h3 className="mb-3 flex items-center gap-2 text-sm font-medium">
                                <SlidersHorizontal
                                    aria-hidden="true"
                                    className="text-icon size-4"
                                />
                                Параметры измерения
                            </h3>
                            <dl className="grid grid-cols-[100px_minmax(0,1fr)] gap-x-2 gap-y-3 text-sm">
                                <dt>Дата</dt>
                                <dd>Из исходных данных прибора</dd>
                                <dt>Каналы</dt>
                                <dd>По выбранному маршруту</dd>
                                <dt>Датчики</dt>
                                <dd>По настройкам измерений</dd>
                            </dl>
                            <p className="text-ink-muted mt-4 text-xs leading-5">
                                Приём сохраняет исходные параметры. Дата и чувствительность из формы
                                не подставляются вместо приборных данных.
                            </p>
                        </div>
                    </>
                ) : (
                    <ImportFiles />
                )}
            </div>
        </div>
    )
}
