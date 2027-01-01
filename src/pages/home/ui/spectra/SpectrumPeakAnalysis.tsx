import {RotateCcw, SlidersHorizontal} from 'lucide-react'
import {useMemo, useRef, useState} from 'react'

import type {SpectraEntry} from '@/features/measurement-selection'
import {Button} from '@/shared/ui/button'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import {useSpectrumPeakEquipment} from '../../hooks/useSpectrumPeakEquipment'
import type {SpectrumPeakParameters} from '../../hooks/useSpectrumPeakParameters'
import {useSpectrumSpinFrequency} from '../../hooks/useSpectrumSpinFrequency'
import type {SpectrumSeries} from '../../model/spectra'
import {analyzeSpectrumPeaks} from '../../utils/spectrum-peak-analysis'
import {SpectrumPeakParametersDialog} from './SpectrumPeakParametersDialog'
import {SpectrumPeakTable} from './SpectrumPeakTable'
import {SpectrumSidePanel} from './SpectrumSidePanel'

export type SpectrumPeakAnalysisControl = {
    id: string
    onClose: () => void
    parameters: SpectrumPeakParameters
}

const spinFormat = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
    useGrouping: false,
})
const unavailableReasons: Record<string, string> = {
    NO_POSITIVE_SPIN_FREQUENCY: 'Положительная оборотная частота не определена',
    RECORD_NOT_FOUND_OR_AMBIGUOUS: 'Запись спектра не найдена или неоднозначна',
    OWNER_UNCONFIRMED: 'Владелец записи не подтверждён',
    POINT_UNCONFIRMED: 'Опора записи не подтверждена',
    POINT_CONFIGURATION_UNAVAILABLE: 'Конфигурация опоры недоступна',
    CONFIGURATION_UNAVAILABLE: 'Конфигурация опоры недоступна',
    RECORD_NOT_SPECTRUM: 'Выбранная запись не является спектром',
    RECORD_DISABLED: 'Запись спектра отключена',
    SOURCE_NOT_SUPPORTED: 'Расчёт недоступен для этого источника',
    SOURCE_GROUP_UNPROVEN: 'Группа записей замера не подтверждена',
}

function frequencyStatus({status, reason}: ReturnType<typeof useSpectrumSpinFrequency>) {
    if (status === 'loading') return 'Расчёт оборотной частоты…'
    if (status === 'unsupported') return 'Сервис расчёта оборотной частоты недоступен'
    if (status === 'error') return reason ?? 'Не удалось рассчитать оборотную частоту'
    if (status === 'unavailable')
        return reason
            ? (unavailableReasons[reason] ?? `Расчётная F₀ недоступна (${reason})`)
            : 'Расчётная F₀ недоступна'
}

/** Показывает пики активного спектра и команды изменения параметров анализа. */
export function SpectrumPeakAnalysis({
    control,
    entry,
    series,
    seriesPending,
    leftMarkerHz,
    rightMarkerHz,
    activeMarkerSide,
}: {
    control: SpectrumPeakAnalysisControl
    entry: SpectraEntry
    series?: SpectrumSeries | null
    seriesPending: boolean
    leftMarkerHz: number
    rightMarkerHz?: number
    activeMarkerSide: 'left' | 'right'
}) {
    const [parameterDraft, setParameterDraft] = useState<{
        frequency: number | undefined
        threshold: number
    } | null>(null)
    const editTrigger = useRef<HTMLButtonElement>(null)
    const spin = useSpectrumSpinFrequency(entry, true)
    const {id, onClose, parameters} = control
    const frequency = parameters.manualFrequency ?? spin.spinFrequencyHz ?? undefined
    const characteristicFrequencies = useSpectrumPeakEquipment(
        entry,
        frequency,
        spin.status === 'available'
            ? {
                  uid: spin.uid,
                  source: spin.configurationSource,
                  semanticSha256: spin.configurationSemanticSha256,
              }
            : undefined,
    )
    const {threshold} = parameters
    const peaks = useMemo(
        () =>
            series
                ? analyzeSpectrumPeaks(series, entry, {
                      rotationFrequencyHz: frequency,
                      threshold,
                      characteristicFrequencies,
                  })
                : [],
        [characteristicFrequencies, entry, frequency, series, threshold],
    )
    const status = frequencyStatus(spin)

    return (
        <SpectrumSidePanel id={id} title="Анализ пиков в спектре" onClose={onClose}>
            <div className="flex items-center justify-between gap-1">
                <p className="text-sm tabular-nums" aria-live="polite">
                    F₀{' '}
                    <span>
                        {frequency === undefined ? '—' : `${spinFormat.format(frequency)} Гц`}
                    </span>
                    {parameters.manualFrequency !== undefined && (
                        <span className="text-ink-muted ml-1 text-xs">(вручную)</span>
                    )}
                </p>
                <TooltipProvider>
                    <div className="flex shrink-0 gap-1">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    ref={editTrigger}
                                    aria-label="Изменить параметры"
                                    onClick={() => setParameterDraft({frequency, threshold})}
                                >
                                    <SlidersHorizontal className="size-4" aria-hidden="true" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>Изменить параметры</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label="Восстановить оборотную частоту"
                                    disabled={parameters.manualFrequency === undefined}
                                    onClick={() => parameters.restore()}
                                >
                                    <RotateCcw className="size-4" aria-hidden="true" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>Восстановить оборотную частоту</TooltipContent>
                        </Tooltip>
                    </div>
                </TooltipProvider>
            </div>
            {status && (parameters.manualFrequency === undefined || spin.status === 'error') && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2">
                    <output className="text-ink-muted block text-xs wrap-break-word">
                        {status}
                    </output>
                    {spin.status === 'error' && (
                        <Button
                            type="button"
                            variant="link"
                            size="xs"
                            className="px-0"
                            onClick={() => void spin.retry()}
                        >
                            Повторить
                        </Button>
                    )}
                </div>
            )}
            {peaks.length > 0 ? (
                <SpectrumPeakTable
                    peaks={peaks}
                    leftMarkerHz={leftMarkerHz}
                    rightMarkerHz={rightMarkerHz}
                    activeMarkerSide={activeMarkerSide}
                />
            ) : (
                <p className="text-ink-muted mt-2 text-sm">
                    {seriesPending
                        ? 'Загрузка спектра…'
                        : series
                          ? 'Пики не найдены'
                          : 'Отсчёты спектра недоступны'}
                </p>
            )}
            {parameterDraft && (
                <SpectrumPeakParametersDialog
                    frequency={parameterDraft.frequency}
                    threshold={parameterDraft.threshold}
                    onApply={(frequency, threshold) => parameters.change(frequency, threshold)}
                    onClose={() => setParameterDraft(null)}
                    onCloseAutoFocus={(event) => {
                        if (!editTrigger.current?.isConnected) return
                        event.preventDefault()
                        editTrigger.current.focus()
                    }}
                />
            )}
        </SpectrumSidePanel>
    )
}
