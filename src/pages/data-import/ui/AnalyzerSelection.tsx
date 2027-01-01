import {SelectField} from '@/shared/ui/select-field'

import type {DataImportPageModel} from '../hooks/useDataImport'

export function AnalyzerSelection({model}: {model: DataImportPageModel}) {
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <SelectField
                id="import-analyzer"
                aria-label="Анализатор"
                className="text-icon-action max-w-full min-w-0 rounded-sm border-transparent bg-transparent px-0 text-2xl shadow-none"
                value={model.selectedAnalyzerId}
                selectedLabel={model.selectedAnalyzerName}
                onValueChange={(value) => model.update('device', value)}
                options={[
                    {
                        value: '',
                        label: model.registryLoading
                            ? 'Загрузка анализаторов…'
                            : model.registryError && !model.devices.length
                              ? 'Реестр приборов недоступен'
                              : 'Выберите анализатор',
                    },
                    ...model.devices.map((device) => ({
                        value: device.id,
                        label: device.name,
                    })),
                ]}
            />
            {model.registryEmpty && (
                <p className="text-ink-muted w-full text-xs">Нет доступных анализаторов.</p>
            )}
        </div>
    )
}
