import {Info} from 'lucide-react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/shared/ui/table'

import {useParameterRows} from '../hooks/useParameterRows'
import type {DiagnosisParameter} from '../model/diagnosis'
import {DiagnosisHighLimit} from './DiagnosisHighLimit'
import {DiagnosisParameterState} from './DiagnosisParameterState'
import {DiagnosisParameterValue} from './DiagnosisParameterValue'
const format = (value: number | null) =>
    value === null ? '—' : new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 3}).format(value)
export function DiagnosisParameterTable({
    parameters,
    onSelect,
    detailsPending = false,
    detailsError = false,
    compact = false,
    indicatorsFirst = false,
    blankMissingValues = false,
}: {
    parameters: DiagnosisParameter[]
    onSelect: (parameter: DiagnosisParameter) => void
    detailsPending?: boolean
    detailsError?: boolean
    compact?: boolean
    indicatorsFirst?: boolean
    blankMissingValues?: boolean
}) {
    const rows = useParameterRows(parameters)
    const formatCell = (value: number | null) =>
        blankMissingValues && value === null ? '' : format(value)
    const indicatorHeaders = (
        <>
            <TableHead className="w-8 p-0">
                <span className="sr-only">Состояние</span>
            </TableHead>
            <TableHead className="w-8 p-0">
                <span className="sr-only">Дополнительная информация</span>
            </TableHead>
        </>
    )
    return (
        <Table
            containerClassName="overflow-visible"
            className={`text-left [&_td]:align-middle ${indicatorsFirst ? 'w-auto min-w-[464px]' : compact ? 'w-full min-w-[440px]' : 'w-full min-w-[590px]'} ${compact ? 'text-sm' : 'text-base'}`}
        >
            <TableHeader
                className={`text-ink-muted [&_th]:h-auto [&_th]:text-inherit [&_tr]:border-0 ${compact ? 'text-xs whitespace-nowrap' : ''}`}
            >
                <TableRow className="border-0 hover:bg-transparent">
                    {indicatorsFirst && indicatorHeaders}
                    <TableHead
                        className={`px-0 py-2 font-normal whitespace-normal ${indicatorsFirst ? 'max-w-40' : ''}`}
                    >
                        Диагностический параметр
                    </TableHead>
                    <TableHead className="px-2 text-right font-normal">Н. уставка</TableHead>
                    <TableHead className="px-2 text-right font-normal">В. уставка</TableHead>
                    <TableHead className="px-2 text-right font-normal">Значение</TableHead>
                    {indicatorsFirst ? (
                        <TableHead className="w-8 p-0">
                            <span className="sr-only">Активность параметра</span>
                        </TableHead>
                    ) : (
                        indicatorHeaders
                    )}
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map(({key, parameter: p, control, selected, select, change}) => {
                    const enabled = control?.enabled ?? p.enabled
                    const valueLabel =
                        !blankMissingValues && p.value === null && p.enabled !== false
                            ? '???'
                            : formatCell(p.value)
                    const checkbox = (
                        <Checkbox
                            disabled={!control?.change}
                            onCheckedChange={(value) => control?.change?.(value === true)}
                            className={`${compact ? 'size-3.5' : ''} disabled:opacity-100`}
                            checked={enabled ?? 'indeterminate'}
                            aria-label={`Активность параметра ${p.name} в диагнозе`}
                            title={control?.title ?? 'Состояние параметра в сохранённом диагнозе'}
                        />
                    )
                    const indicatorCells = (
                        <>
                            <TableCell className="w-8 px-1 py-0">
                                <DiagnosisParameterState parameter={p} compact={compact} />
                            </TableCell>
                            <TableCell className="w-8 px-1 py-0">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={detailsPending || detailsError}
                                    onClick={() => onSelect(p)}
                                    aria-label={`Дополнительная информация: ${p.name}`}
                                    title="Дополнительная информация"
                                    className={`text-icon-action flex ${compact ? 'size-5' : 'size-6'} hover:bg-transparent hover:text-current disabled:opacity-100`}
                                >
                                    <Info className={compact ? 'size-5' : 'size-6'} />
                                </Button>
                            </TableCell>
                        </>
                    )

                    return (
                        <TableRow
                            key={key}
                            onClick={select}
                            data-state={selected ? 'selected' : undefined}
                            className={`border-0 ${compact ? 'h-6' : 'h-8'} ${enabled === false ? 'text-gray-400' : ''}`}
                        >
                            {indicatorsFirst && indicatorCells}
                            <TableCell className={compact ? 'px-0 py-0.5' : 'px-0 py-1'}>
                                <span
                                    className={`inline-flex items-center ${compact ? 'gap-1' : 'gap-2'}`}
                                >
                                    {!indicatorsFirst && checkbox}
                                    <Button
                                        variant="ghost"
                                        className={`h-auto p-0 text-left hover:bg-transparent hover:text-current ${compact ? 'text-sm' : 'text-lg'} font-normal ${indicatorsFirst ? 'max-w-40 wrap-anywhere whitespace-normal' : ''} ${enabled === false ? 'text-gray-400' : ''}`}
                                        disabled={detailsPending || detailsError}
                                        onClick={() => onSelect(p)}
                                        title={compact ? p.name : undefined}
                                    >
                                        <span className={compact ? 'max-w-40 truncate' : undefined}>
                                            {p.name}
                                        </span>
                                    </Button>
                                </span>
                            </TableCell>
                            <TableCell className="px-2 py-0 text-right">
                                {formatCell(p.low)}
                            </TableCell>
                            <TableCell className="px-2 py-0 text-right">
                                {control?.highLimit ? (
                                    <DiagnosisHighLimit
                                        key={JSON.stringify(p.source)}
                                        name={p.name}
                                        control={control.highLimit}
                                        saved={p.high}
                                        label={formatCell(p.high)}
                                    />
                                ) : (
                                    formatCell(p.high)
                                )}
                            </TableCell>
                            <TableCell className="px-2 py-0 text-right">
                                {change ? (
                                    <DiagnosisParameterValue
                                        name={p.name}
                                        value={p.value}
                                        selected={selected}
                                        label={valueLabel}
                                        change={change}
                                    />
                                ) : (
                                    valueLabel
                                )}
                            </TableCell>
                            {indicatorsFirst ? (
                                <TableCell className="w-8 px-1 py-0 text-center">
                                    {checkbox}
                                </TableCell>
                            ) : (
                                indicatorCells
                            )}
                        </TableRow>
                    )
                })}
            </TableBody>
        </Table>
    )
}
