import {useId} from 'react'
import {Controller, useFormContext, useWatch} from 'react-hook-form'
import type {z} from 'zod'

import {Checkbox} from '@/shared/ui/checkbox'
import {Input} from '@/shared/ui/input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

import {MachineIdentityField} from './MachineIdentityField'
import type {MachineValues, Counts, ShaftOption, resources} from './model'
import type {StandardIdentity} from './suggestions'
import {useMachineSuggestions} from './useMachineSuggestions'

const row = 'grid items-center gap-2 sm:grid-cols-2 sm:gap-4'

export function MachineFields({
    recordId,
    inheritName = false,
    standards,
    counts,
    reports = [],
    shafts,
    children,
}: {
    recordId?: number
    inheritName?: boolean
    standards?: StandardIdentity[]
    counts: Counts
    reports?: z.infer<typeof resources.reportOptions>
    shafts: ShaftOption[]
    children?: React.ReactNode
}) {
    const form = useFormContext<MachineValues>()
    const {
        control,
        register,
        setValue,
        getValues,
        formState: {errors},
    } = form
    const id = useId()
    const suggestions = useMachineSuggestions(recordId, standards)
    const reportId = useWatch({control, name: 'reportId'})
    return (
        <>
            <MachineIdentityField
                name="name"
                label="Название"
                options={suggestions.names}
                duplicate={
                    standards
                        ? 'В базе эталонов уже есть агрегат с таким названием.'
                        : 'В рабочей базе уже есть агрегат с таким названием.'
                }
            />
            <MachineIdentityField name="unitid" label="Идентификатор" options={suggestions.codes} />
            {children}
            {counts && (
                <div className="bg-muted flex justify-between gap-2 rounded-md px-3 py-2 text-sm tabular-nums">
                    <span>Блоков: {counts.blocks}</span>
                    <span>Валов: {counts.shafts}</span>
                    <span>Опор: {counts.fulcrums}</span>
                </div>
            )}
            <label className={row} htmlFor={id + '-shaft'}>
                Задающий вал
                <Controller
                    control={control}
                    name="masterShaftNo"
                    render={({field}) =>
                        !shafts.length && field.value === 1 ? (
                            <Input id={id + '-shaft'} readOnly value="1" />
                        ) : (
                            <Select
                                value={String(field.value ?? 'none')}
                                onValueChange={(v) =>
                                    field.onChange(v === 'none' ? null : Number(v))
                                }
                            >
                                <SelectTrigger
                                    id={id + '-shaft'}
                                    aria-label="Задающий вал"
                                    aria-invalid={!!errors.masterShaftNo}
                                    aria-describedby={
                                        errors.masterShaftNo ? id + '-master-error' : undefined
                                    }
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Не выбран</SelectItem>
                                    {shafts
                                        .filter((s) => s.number !== null)
                                        .map((s) => (
                                            <SelectItem key={s.id} value={String(s.number)}>
                                                Вал {s.number}
                                            </SelectItem>
                                        ))}
                                </SelectContent>
                            </Select>
                        )
                    }
                />
            </label>
            {errors.masterShaftNo && (
                <span id={id + '-master-error'} role="alert">
                    {errors.masterShaftNo.message}
                </span>
            )}
            <label className={row} htmlFor={id + '-interval'}>
                Макс. период между осмотрами (дней)
                <Input
                    id={id + '-interval'}
                    type="number"
                    aria-invalid={!!errors.maxInspectIntervalDays}
                    {...register('maxInspectIntervalDays', {valueAsNumber: true})}
                />
            </label>
            {errors.maxInspectIntervalDays && (
                <span role="alert">{errors.maxInspectIntervalDays.message}</span>
            )}
            <Controller
                control={control}
                name="isVertical"
                render={({field}) => (
                    <label className={row} htmlFor={id + '-vertical'}>
                        Вертикальный агрегат
                        <Checkbox
                            id={id + '-vertical'}
                            checked={field.value}
                            onCheckedChange={(v) => {
                                const current = getValues('name')
                                const vertical = v === true
                                if (field.value !== vertical) {
                                    if (
                                        (!inheritName || current.trim()) &&
                                        current.includes('(В)') !== vertical
                                    )
                                        setValue(
                                            'name',
                                            vertical ? current + '(В)' : current.replace('(В)', ''),
                                        )
                                    const profile = reports.find((r) => r.id === reportId)
                                    setValue(
                                        'reportId',
                                        (vertical ? profile?.vertical : profile?.horizontal) ?? -1,
                                    )
                                }
                                field.onChange(vertical)
                            }}
                        />
                    </label>
                )}
            />
            <label className={row} htmlFor={id + '-report'}>
                Шаблон протокола
                <Select
                    value={String(reportId)}
                    onValueChange={(v) => setValue('reportId', Number(v), {shouldDirty: true})}
                >
                    <SelectTrigger
                        id={id + '-report'}
                        aria-label="Шаблон протокола"
                        className="h-auto min-h-8 w-full min-w-0 text-left whitespace-normal [&_[data-slot=select-value]]:line-clamp-none"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="-1">Использовать шаблон по умолчанию</SelectItem>
                        {reports
                            .filter((r) => r.id !== -1)
                            .map((r) => (
                                <SelectItem key={r.id} value={String(r.id)}>
                                    {r.name}
                                </SelectItem>
                            ))}
                        {reportId !== -1 && !reports.some((r) => r.id === reportId) && (
                            <SelectItem disabled value={String(reportId)}>
                                Недоступен · {reportId}
                            </SelectItem>
                        )}
                    </SelectContent>
                </Select>
            </label>
            <Controller
                control={control}
                name="monitoring"
                render={({field}) => (
                    <label className={row} htmlFor={id + '-monitoring'}>
                        Мониторинг
                        <Checkbox
                            id={id + '-monitoring'}
                            checked={field.value}
                            onCheckedChange={(v) => field.onChange(v === true)}
                        />
                    </label>
                )}
            />
        </>
    )
}
