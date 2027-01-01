import {Info, Search} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

import type {useDiagnosis} from '../hooks/useDiagnosis'
import type {DefectSort} from '../utils/utils'

export function DiagnosisFilters({
    model,
    onInformation,
}: {
    model: ReturnType<typeof useDiagnosis>
    onInformation: () => void
}) {
    return (
        <div className="flex min-w-0 flex-wrap items-center gap-2 gap-y-[8px]">
            <SegmentedControl
                aria-label="Фильтр дефектов"
                value={model.filter}
                onValueChange={model.setFilter}
                options={[
                    {value: 'identified', label: 'Выявленные'},
                    {value: 'no-data', label: 'Нет данных'},
                    {value: 'all', label: 'Все'},
                ]}
            />
            <Select value={model.sort} onValueChange={(v) => model.setSort(v as DefectSort)}>
                <SelectTrigger
                    aria-label="Сортировка дефектов"
                    className="bg-muted min-w-37.5 rounded-full border-0 px-3 text-base"
                >
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="default">Все</SelectItem>
                    <SelectItem value="strength">Сила дефекта</SelectItem>
                    <SelectItem value="probability">Вероятность</SelectItem>
                </SelectContent>
            </Select>
            <Button
                variant="ghost"
                disabled={!model.information.length}
                onClick={onInformation}
                className="bg-muted h-7 gap-2 rounded-full px-3 text-base font-normal"
            >
                Информация <Info className="text-primary size-5" aria-hidden="true" />
            </Button>
            <div className="relative w-50 max-w-full">
                <Input
                    type="search"
                    aria-label="Поиск по дефектам"
                    placeholder="Поиск по дефектам"
                    value={model.search}
                    onChange={(event) => model.setSearch(event.target.value)}
                    className="pr-9"
                />
                <Search
                    className="text-ink-muted pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
                    aria-hidden="true"
                />
            </div>
        </div>
    )
}
