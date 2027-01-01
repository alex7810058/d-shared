import {ChevronRight} from 'lucide-react'
import {useRef, type Ref} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import {
    spectrumFills,
    spectrumViewModes,
    type SpectrumDisplay,
    type SpectrumHarmonicsMode,
} from '../../model/spectrum-display'

const toolbarIcons = import.meta.glob<string>('./toolbar-icons/*.svg', {
    eager: true,
    import: 'default',
    query: '?inline',
})

const printActions = [
    {label: 'Предварительный просмотр печати', icon: 'preview', emphasized: true},
    {label: 'Печать', icon: 'print'},
    {label: 'Настроить печать', icon: 'print-settings'},
]

type ToolbarOption = {label: string; icon?: string}
type SpectrumUnit = 1 | 2 | 4

const unitLabels: Record<SpectrumUnit, string> = {
    1: 'Ускорение',
    2: 'Скорость',
    4: 'Перемещение',
}
const relativeFrequencyOption = 'Отн. F₀'
const decibelsOption = 'В децибелах'
const harmonicsLabels: Record<SpectrumHarmonicsMode, string> = {
    none: 'Не показывать',
    marker: 'Маркера',
    rotation: 'F₀',
    bearing: 'Подшипник',
}

const selectors = [
    {
        label: 'Вид',
        setting: 'view',
        compact: true,
        options: [...spectrumViewModes.map((label) => ({label})), {label: 'Установить шаг…'}],
    },
    {
        label: 'Заливка',
        setting: 'fill',
        options: spectrumFills.map((label) => ({label})),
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
    },
    {
        label: 'Гармоники',
        options: [
            {label: 'Не показывать', icon: 'no-harmonics'},
            {label: 'F₀', icon: 'rotation-harmonics'},
            {label: 'Маркера', icon: 'marker-harmonics'},
            {label: 'Подшипник', icon: 'bearing-harmonics'},
        ],
    },
] satisfies Array<{
    label: string
    defaultValue?: string
    setting?: keyof SpectrumDisplay
    compact?: boolean
    options: ToolbarOption[]
}>

const panelButtonClass =
    'h-10 justify-start gap-1.5 rounded-[8px] border border-transparent bg-gray-5 px-2.5 text-sm font-normal text-gray-70 hover:bg-blue-10 aria-pressed:border-blue-80 aria-pressed:bg-blue-10 aria-pressed:text-blue-80 aria-pressed:hover:bg-blue-20'

function ToolbarIcon({name}: {name: string}) {
    const source = toolbarIcons[`./toolbar-icons/${name}.svg`]

    return (
        <span
            aria-hidden="true"
            data-spectra-toolbar-icon
            className="block size-[18px] shrink-0 bg-current mask-contain mask-no-repeat"
            style={{maskImage: `url("${source}")`}}
        />
    )
}

function SpectrumPanelToggle({
    trigger,
    id,
    open,
    onToggle,
    icon,
    label,
}: {
    trigger: Ref<HTMLButtonElement>
    id?: string
    open: boolean
    onToggle: () => void
    icon: string
    label: string
}) {
    return (
        <Button
            type="button"
            variant="ghost"
            className={cn(
                panelButtonClass,
                'aria-expanded:border-blue-80 aria-expanded:bg-blue-10 aria-expanded:text-blue-80 aria-expanded:hover:bg-blue-20',
            )}
            ref={trigger}
            disabled={!id}
            aria-controls={open ? id : undefined}
            aria-expanded={open}
            onClick={onToggle}
        >
            <ToolbarIcon name={icon} />
            {label}
        </Button>
    )
}

/** Панель настроек и команд просмотра спектров. */
export function SpectraToolbar({
    display,
    onDisplayChange,
    onRestoreChartFocus,
    selectedUnit,
    canChangeUnits,
    onUnitChange,
    decibels,
    canUseDecibels,
    onDecibelsChange,
    relativeFrequency,
    canUseRelativeFrequency,
    onRelativeFrequencyChange,
    harmonicsMode,
    canUseHarmonics,
    canUseRotationHarmonics,
    onHarmonicsModeChange,
    onOpenInformativeFrequencies,
    onOpenSpacing,
    legendId,
    legendOpen,
    onToggleLegend,
    legendTrigger,
    chartHelpSlot,
    chartResetSlot,
    peakAnalysisTrigger,
    peakAnalysisId,
    peakAnalysisOpen,
    onTogglePeakAnalysis,
    sectionTrigger,
    sectionId,
    sectionOpen,
    onToggleSection,
}: {
    display: SpectrumDisplay
    onDisplayChange: (display: SpectrumDisplay) => void
    onRestoreChartFocus: () => boolean
    selectedUnit: SpectrumUnit | undefined
    canChangeUnits: boolean
    onUnitChange: (unit: SpectrumUnit) => void
    decibels: boolean
    canUseDecibels: boolean
    onDecibelsChange: (enabled: boolean) => void
    relativeFrequency: boolean
    canUseRelativeFrequency: boolean
    onRelativeFrequencyChange: (relative: boolean) => void
    harmonicsMode: SpectrumHarmonicsMode
    canUseHarmonics: boolean
    canUseRotationHarmonics: boolean
    onHarmonicsModeChange: (mode: SpectrumHarmonicsMode) => void
    onOpenInformativeFrequencies?: (trigger: HTMLButtonElement) => void
    onOpenSpacing?: (trigger: HTMLElement) => void
    legendId?: string
    legendOpen: boolean
    onToggleLegend: () => void
    chartHelpSlot?: Ref<HTMLSpanElement>
    chartResetSlot?: Ref<HTMLSpanElement>
    legendTrigger: Ref<HTMLButtonElement>
    peakAnalysisTrigger: Ref<HTMLButtonElement>
    peakAnalysisId?: string
    peakAnalysisOpen: boolean
    onTogglePeakAnalysis: () => void
    sectionTrigger: Ref<HTMLButtonElement>
    sectionId?: string
    sectionOpen: boolean
    onToggleSection: () => void
}) {
    const legendLabel = legendOpen ? 'Свернуть легенду' : 'Показать легенду'
    const viewTrigger = useRef<HTMLButtonElement>(null)
    const afterSelect = useRef<'chart' | 'spacing' | null>(null)
    const relativeFrequencyAction = relativeFrequency ? 'Отключить F₀' : relativeFrequencyOption
    const decibelsAction = decibels ? 'Отключить дБ' : decibelsOption

    function changeDisplay(setting: keyof SpectrumDisplay | undefined, value: string) {
        if (setting === 'view') {
            if (value === 'Установить шаг…') {
                afterSelect.current = 'spacing'
                return
            }
            const view = spectrumViewModes.find((option) => option === value)
            if (view) onDisplayChange({...display, view})
        }
        if (setting === 'fill') {
            const fill = spectrumFills.find((option) => option === value)
            if (fill) onDisplayChange({...display, fill})
        }
    }

    function changeUnit(value: string) {
        if (value === relativeFrequencyOption) {
            if (canUseRelativeFrequency) onRelativeFrequencyChange(!relativeFrequency)
            return
        }
        if (value === decibelsOption) {
            if (canUseDecibels) onDecibelsChange(!decibels)
            return
        }
        if (!canChangeUnits) return
        const unit = ([1, 2, 4] as const).find((candidate) => unitLabels[candidate] === value)
        if (unit !== undefined) onUnitChange(unit)
    }

    function changeHarmonics(value: string) {
        const mode = (Object.keys(harmonicsLabels) as SpectrumHarmonicsMode[]).find(
            (candidate) => harmonicsLabels[candidate] === value,
        )
        if (mode) onHarmonicsModeChange(mode)
    }

    return (
        <fieldset
            aria-label="Управление просмотром спектров"
            className="flex min-w-0 items-start gap-2 p-1"
        >
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <TooltipProvider>
                    <div className="flex gap-1">
                        {printActions.map(({label, icon, emphasized}) => (
                            <Tooltip key={label}>
                                <TooltipTrigger asChild>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon-lg"
                                        aria-label={label}
                                        className={cn(
                                            'w-8 rounded-[8px]',
                                            emphasized
                                                ? 'border-blue-80 bg-blue-10 text-blue-80 hover:bg-blue-20 hover:text-blue-80 border'
                                                : 'bg-gray-5 text-icon hover:bg-blue-10 hover:text-blue-80',
                                        )}
                                    >
                                        <ToolbarIcon name={icon} />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent sideOffset={4}>{label}</TooltipContent>
                            </Tooltip>
                        ))}
                    </div>
                </TooltipProvider>

                {selectors.map(({label, compact, options, setting}) => (
                    <Select
                        key={label}
                        value={
                            label === 'Размерность'
                                ? selectedUnit === undefined
                                    ? ''
                                    : unitLabels[selectedUnit]
                                : label === 'Гармоники'
                                  ? harmonicsLabels[harmonicsMode]
                                  : setting
                                    ? display[setting]
                                    : undefined
                        }
                        disabled={
                            (label === 'Гармоники' && !canUseHarmonics) ||
                            (label === 'Размерность' &&
                                !canChangeUnits &&
                                !canUseDecibels &&
                                !canUseRelativeFrequency)
                        }
                        onValueChange={(value) => {
                            afterSelect.current = 'chart'
                            if (label === 'Размерность') changeUnit(value)
                            else if (label === 'Гармоники') changeHarmonics(value)
                            else changeDisplay(setting, value)
                        }}
                    >
                        <SelectTrigger
                            ref={label === 'Вид' ? viewTrigger : undefined}
                            aria-label={label}
                            title={
                                label === 'Вид'
                                    ? 'В режимах «Поднятый» и «3D» при нескольких спектрах: сфокусируйте график и нажмите Shift+↑ или Shift+↓ для изменения расстояния. Угол оси Z фиксирован.'
                                    : undefined
                            }
                            className={cn(
                                'bg-gray-5 text-gray-70 hover:bg-blue-10 h-10 shrink-0 gap-1 rounded-[8px] border-transparent px-2 [&>svg]:hidden',
                                compact ? 'w-25' : 'w-32',
                            )}
                        >
                            <span className="flex min-w-0 flex-col items-start gap-0">
                                <span className="text-sm leading-4">{label}</span>
                                <span className="text-gray-60 text-xs leading-4 [&_[data-spectra-toolbar-icon]]:hidden">
                                    <SelectValue
                                        placeholder={
                                            label === 'Размерность' && decibels
                                                ? decibelsOption
                                                : undefined
                                        }
                                    >
                                        {label === 'Размерность' && decibels
                                            ? decibelsOption
                                            : undefined}
                                    </SelectValue>
                                </span>
                            </span>
                            <ToolbarIcon name="chevron-down" />
                        </SelectTrigger>
                        <SelectContent
                            onCloseAutoFocus={(event) => {
                                const action = afterSelect.current
                                afterSelect.current = null
                                if (action === 'chart' && onRestoreChartFocus()) {
                                    event.preventDefault()
                                    return
                                }
                                if (setting !== 'view' || action !== 'spacing') return
                                event.preventDefault()
                                const trigger = viewTrigger.current
                                if (trigger)
                                    setTimeout(() => {
                                        if (trigger.isConnected) onOpenSpacing?.(trigger)
                                    }, 0)
                            }}
                            position="popper"
                            align="start"
                            sideOffset={2}
                            className="w-[154px] min-w-0 overflow-visible rounded-none border-0 bg-transparent shadow-none data-[side=bottom]:translate-y-0 data-[side=top]:translate-y-0 [&_[data-radix-select-viewport]]:grid [&_[data-radix-select-viewport]]:gap-1 [&_[data-radix-select-viewport]]:p-0"
                        >
                            {options.map(({label: option, icon}: ToolbarOption) => {
                                const isRelative = option === relativeFrequencyOption
                                const isDecibels = option === decibelsOption
                                const optionText = isRelative
                                    ? relativeFrequencyAction
                                    : isDecibels
                                      ? decibelsAction
                                      : option
                                const optionEnabled = isRelative
                                    ? canUseRelativeFrequency
                                    : isDecibels
                                      ? canUseDecibels
                                      : canChangeUnits
                                return (
                                    <SelectItem
                                        key={option}
                                        value={option}
                                        textValue={optionText}
                                        disabled={
                                            (option === 'Установить шаг…' && !onOpenSpacing) ||
                                            (label === 'Размерность' && !optionEnabled) ||
                                            (label === 'Гармоники' &&
                                                option === harmonicsLabels.rotation &&
                                                !canUseRotationHarmonics)
                                        }
                                        className="bg-gray-5 text-gray-70 focus:bg-blue-10 focus:text-blue-80 focus-visible:outline-blue-80 data-[state=checked]:border-blue-80 data-[state=checked]:bg-blue-10 data-[state=checked]:text-blue-80 h-10 rounded-[8px] border border-transparent pr-1 pl-[15px] text-sm font-normal focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-solid [&>[data-slot=select-item-indicator]]:hidden"
                                    >
                                        {icon && <ToolbarIcon name={icon} />}
                                        {optionText}
                                    </SelectItem>
                                )
                            })}
                        </SelectContent>
                    </Select>
                ))}

                <Button
                    type="button"
                    variant="ghost"
                    className={panelButtonClass}
                    aria-haspopup="dialog"
                    aria-keyshortcuts="F5"
                    disabled={!onOpenInformativeFrequencies}
                    onClick={(event) => onOpenInformativeFrequencies?.(event.currentTarget)}
                >
                    <ToolbarIcon name="informative-frequencies" />
                    Инф. частоты
                </Button>
                <SpectrumPanelToggle
                    trigger={peakAnalysisTrigger}
                    id={peakAnalysisId}
                    open={peakAnalysisOpen}
                    onToggle={onTogglePeakAnalysis}
                    icon="peak-analysis"
                    label="Анализ пиков"
                />
                <SpectrumPanelToggle
                    trigger={sectionTrigger}
                    id={sectionId}
                    open={sectionOpen}
                    onToggle={onToggleSection}
                    icon="section"
                    label="Сечение"
                />
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon-sm"
                                className="size-10 motion-reduce:transition-none"
                                ref={legendTrigger}
                                disabled={!legendId}
                                aria-label={legendLabel}
                                aria-controls={legendId}
                                aria-expanded={legendOpen}
                                onClick={onToggleLegend}
                            >
                                <ChevronRight
                                    aria-hidden="true"
                                    className={cn(
                                        'motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-in-out',
                                        legendOpen
                                            ? '-rotate-90 @min-[64rem]:rotate-0'
                                            : 'rotate-90 @min-[64rem]:rotate-180',
                                    )}
                                />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent className="motion-reduce:animate-none" sideOffset={4}>
                            {legendLabel}
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
                {chartHelpSlot && (
                    <span ref={chartHelpSlot} className="flex items-center empty:hidden" />
                )}
            </div>
            {chartResetSlot && (
                <span ref={chartResetSlot} className="flex shrink-0 items-center empty:hidden" />
            )}
        </fieldset>
    )
}
