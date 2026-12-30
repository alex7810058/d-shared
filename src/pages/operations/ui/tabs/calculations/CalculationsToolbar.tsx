import {
    Eye,
    Printer,
    PrinterCheck,
    AudioLines,
    ChartColumnDecreasing,
    ListX,
    ChartArea,
    type LucideIcon,
} from 'lucide-react'

import {
    type SpectrumDisplay,
    spectrumFills,
    spectrumViewModes,
} from '@/pages/home/model/spectrum-display.ts'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {Select, SelectTrigger} from '@/shared/ui/select'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

const printActions = [
    {label: 'Предварительный просмотр печати', icon: Eye, emphasized: false},
    {label: 'Печать', icon: Printer},
    {label: 'Настроить печать', icon: PrinterCheck},
]

type ToolbarOption = {label: string; icon?: string}

const relativeFrequencyOption = 'Отн. F₀'
const decibelsOption = 'В децибелах'

const selectors = [
    {
        label: 'Вид',
        setting: 'view',
        compact: true,
        options: [...spectrumViewModes.map((label) => ({label})), {label: 'Установить шаг…'}],
        defaultValue: spectrumViewModes[0],
    },
    {
        label: 'Заливка',
        setting: 'fill',
        options: spectrumFills.map((label) => ({label})),
        defaultValue: spectrumFills[0],
    },
    {
        label: 'Размерность',
        options: [
            {label: 'Ускорение', icon: 'acceleration'},
            {label: 'Скорость', icon: 'velocity'},
            {label: 'Перемещение', icon: 'displacement'},
            {label: decibelsOption, icon: 'decibels'},
            {label: relativeFrequencyOption, icon: 'relative-frequency'},
        ],
        defaultValue: 'Не выбрана',
    },
    {
        label: 'Гармоники',
        options: [
            {label: 'Не показывать', icon: 'no-harmonics'},
            {label: 'F₀', icon: 'rotation-harmonics'},
            {label: 'Маркера', icon: 'marker-harmonics'},
            {label: 'Подшипник', icon: 'bearing-harmonics'},
        ],
        defaultValue: 'Не показывать',
    },
] satisfies Array<{
    label: string
    defaultValue?: string
    setting?: keyof SpectrumDisplay
    compact?: boolean
    options: ToolbarOption[]
}>

export function CalculationsToolbar() {
    return (
        <fieldset
            aria-label="Управление просмотром спектров"
            className="flex min-w-0 items-start gap-2 p-1"
        >
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <TooltipProvider>
                    <div className="flex gap-1">
                        {printActions.map(({label, icon, emphasized}) => {
                            const Icon: LucideIcon = icon
                            return (
                                <Tooltip key={label}>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            aria-label={label}
                                            className={cn(
                                                'w-10 h-10 rounded-[8px]',
                                                emphasized
                                                    ? 'border-blue-80 bg-blue-10 text-blue-80 hover:bg-blue-20 hover:text-blue-80 border'
                                                    : 'bg-gray-5 text-icon hover:bg-blue-10 hover:text-blue-80',
                                            )}
                                        >
                                            <Icon className="size-6" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent sideOffset={4}>{label}</TooltipContent>
                                </Tooltip>
                            )
                        })}
                    </div>
                </TooltipProvider>

                {selectors.map(({label, compact, defaultValue}) => (
                    <Select
                        key={label}
                        value={undefined}
                        disabled={false}
                        onValueChange={() => false}
                    >
                        <SelectTrigger
                            ref={undefined}
                            aria-label={label}
                            title={
                                label === 'Вид'
                                    ? 'В режимах «Поднятый» и «3D» при нескольких спектрах: сфокусируйте график и нажмите Shift+↑ или Shift+↓ для изменения расстояния. Угол оси Z фиксирован.'
                                    : undefined
                            }
                            className={cn(
                                'bg-gray-5 text-gray-70 hover:bg-blue-10 h-10 shrink-0 gap-2 rounded-[8px] border-transparent px-2',
                                compact ? 'w-25' : 'w-35',
                            )}
                        >
                            <span className="flex min-w-0 flex-col items-start gap-0">
                                <span className="text-sm leading-4">{label}</span>
                                <span className="text-gray-60 text-xs leading-4 [&_[data-spectra-toolbar-icon]]:hidden">
                                    {defaultValue}
                                </span>
                            </span>
                        </SelectTrigger>
                    </Select>
                ))}

                <Button
                    type="button"
                    variant="ghost"
                    className="bg-gray-5 text-icon hover:bg-blue-10 hover:text-blue-80 h-10 rounded-[8px] text-sm"
                    disabled={false}
                    onClick={() => false}
                >
                    <AudioLines className="size-6" />
                    Инф. частоты
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    className="bg-gray-5 text-icon hover:bg-blue-10 hover:text-blue-80 h-10 rounded-[8px] text-sm"
                    disabled={false}
                    onClick={() => false}
                >
                    <ChartColumnDecreasing className="size-6" />
                    Анализ пиков
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    className="bg-gray-5 text-icon hover:bg-blue-10 hover:text-blue-80 h-10 rounded-[8px] text-sm"
                    disabled={false}
                    onClick={() => false}
                >
                    <ListX className="size-6" />
                    Легенда
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    className="bg-gray-5 text-icon hover:bg-blue-10 hover:text-blue-80 h-10 rounded-[8px] text-sm"
                    disabled={false}
                    onClick={() => false}
                >
                    <ChartArea className="size-6" />
                    Сечение
                </Button>
            </div>
        </fieldset>
    )
}
