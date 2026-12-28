import {useEffect} from 'react'
import {PageHeader} from '@/shared/ui/page-header'
import {useEquipmentSelection} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {SegmentedControl} from '@/shared/ui/segmented-control'
import {useOperationsTab} from '@/pages/operations/hooks/useOperationsTab'
import {OperationsAcousticsTab} from './tabs/acoustics/OperationsAcousticsTab'
import {OperationsCalculationsTab} from './tabs/calculations/OperationsCalculationsTab'
import {OperationsProcessorsTab} from './tabs/processors/OperationsProcessorsTab'
import {ChartLine, FolderDown, FolderUp, Info} from 'lucide-react'

const processorButtons = [
    {label: 'Обработка сигналов', icon: ChartLine, emphasized: true, disabled: true},
    {label: 'Экспорт', icon: FolderDown, emphasized: false, disabled: true},
    {label: 'Импорт', icon: FolderUp, emphasized: false, disabled: true},
    {label: 'О программе', icon: Info, emphasized: false, disabled: true},
]

export function OperationsPage() {
    const {selected} = useEquipmentSelection()
    const unitName =
        selected?.kind === 'unit' &&
        Number.isSafeInteger(Number(selected.sourceId)) &&
        Number(selected.sourceId) > 0
            ? selected.name
            : undefined
    const isAggregate = selected?.kind === 'unit'
    const tab = useOperationsTab((state) => state.tab) ?? 'acoustics'
    const select = useOperationsTab((state) => state.select)

    // При каждом входе в раздел показываем вкладку «Акустики»
    useEffect(() => {
        select('acoustics')
    }, [select])

    return (
        <section
            aria-label="Операции"
            className="bg-[#f9fafb] min-h-screen max-h-screen h-screen min-w-0 flex flex-col"
        >
            <PageHeader
                className="bg-surface px-16 pt-8 pb-2 border-b border-gray-10"
                rowClassName="min-h-8 gap-5 flex-nowrap"
                heading={
                    <div>
                        {isAggregate ? (
                            <div>
                                <h1 className="type-heading text-[28px] [word-break:break-word]">
                                    {unitName}
                                </h1>
                            </div>
                        ) : (
                            <p className="text-ink-muted mb-2 text-xs">{'Агрегат не выбран'}</p>
                        )}
                    </div>
                }
                actions={
                    <div role="toolbar" aria-label="Действия" className="flex items-center gap-2">
                        {processorButtons.map((btn) => (
                            <Button
                                key={btn.label}
                                variant={btn.emphasized ? 'default' : 'outline'}
                                size="sm"
                                disabled={btn.disabled}
                                title={btn.disabled ? 'Функция в разработке' : undefined}
                            >
                                <btn.icon className="mr-2 h-4 w-4" />
                                {btn.label}
                            </Button>
                        ))}
                    </div>
                }
            />
            {isAggregate && (
                <div className="flex flex-1 flex-col py-4 px-6 max-h-[calc(100vh-75px)]">
                    <SegmentedControl
                        aria-label="Разделы операций"
                        listClassName="mx-2 my-2 shrink-0 self-start m-0 mb-4 bg-gray-5"
                        options={[
                            {value: 'acoustics', ariaLabel: 'Акустики', label: 'Акустики'},
                            {value: 'calculations', ariaLabel: 'Расчеты', label: 'Расчеты'},
                            {value: 'processors', ariaLabel: 'Обработчики', label: 'Обработчики'},
                        ]}
                        value={tab}
                        onValueChange={(next) => {
                            select(next)
                        }}
                        className="min-h-0 flex-1 gap-0"
                    >
                        <OperationsAcousticsTab />
                        <OperationsCalculationsTab />
                        <OperationsProcessorsTab />
                    </SegmentedControl>
                </div>
            )}
        </section>
    )
}
