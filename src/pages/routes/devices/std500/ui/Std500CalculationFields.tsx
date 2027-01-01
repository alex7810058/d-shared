import {useId} from 'react'

import {cn} from '@/shared/lib/utils'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import type {EditorConfigFields} from '../../../model/editor-config'
import {
    routeFunctionFrequencyGroup,
    routeFunctionHeading,
    routeFunctionPair,
    routeFunctionPanel,
    routeFunctionRow,
} from '../../../ui/route-function-layout'
import {directionLabel} from '../../../utils/utils'
import {calculationAverages} from '../../std510/model/std510-calculation'
import {useDeviceCalculationFields} from '../hooks/useDeviceCalculationFields'
import {
    calculationComment,
    calculationEnvelopeFilters,
    calculationEnvelopeFreqs,
    calculationFunctionRouteName,
    calculationKinds,
    calculationSizes,
    changeCalculationMode,
    motionUnits,
    percentUnits,
    scalarModes,
    spectrumModes,
} from '../model/calculation-function'
import {
    hasDeviceCalculationProfile,
    type CalculationStandardFamily,
} from '../model/calculation-standard-family'
import {deviceCalculationProfiles} from '../model/device-calculation-fields'

const legacyMotionUnits = {
    Accel: 'Ускорение(м/c2)',
    Speed: 'Скорость(мм/c)',
    mm: 'Перемещение(мм)',
    mkm: 'Перемещение(мкм)',
}
const legacyPercentUnits = {
    AccelPercent: 'Ускор. (%)',
    SpeedPercent: 'Скор. (%)',
    ShiftPercent: 'Прмщ. (%)',
}
const legacyScalarModes = {
    ...scalarModes,
    EnvLevel: 'Огиб.уровень',
    EnvPeak: 'Огиб.пик',
    Harmonic: 'Гармоники об.частоты',
    ClipCount: 'Клип.N',
    ClipEnergy: 'Клип.E',
}
const harmonics = {'1': '1', '2': '2', '3': '3', '4': '4', '5': '5'}

/** Показывает редактируемые параметры выбранной функции DiesSP. */
export function Std500CalculationFields({
    body,
    disabled,
    family = 'STD500',
    adding = false,
    onChange: changeBody,
}: {
    body: EditorConfigFields
    disabled: boolean
    family?: CalculationStandardFamily
    adding?: boolean
    onChange: (body: EditorConfigFields) => void
}) {
    const id = useId()
    const device = hasDeviceCalculationProfile(family) ? family : undefined
    const deviceProfile = device ? deviceCalculationProfiles[device] : undefined
    const deviceFields = useDeviceCalculationFields(body, changeBody, device)
    const onChange = deviceFields?.change ?? changeBody
    const changeMode =
        deviceFields?.changeMode ??
        ((kind: string, mode: string) => onChange(changeCalculationMode(body, kind, mode)))
    const legacy = family !== 'STD500'
    const controlTypography = family === 'STD500' ? 'text-sm' : undefined
    const selectClassName = cn('w-full min-w-0', controlTypography)
    const kind = body.inputKind ?? ''
    const mode = body.mode === 'Rms' ? 'RMS' : (body.mode ?? '')
    const scalar = kind === 'Scalar'
    const roi = scalar && mode === 'Phase'
    const envelope = mode === 'Rounded'
    const full = mode === 'Full'
    const baseUnits =
        family === 'FALCON'
            ? {...legacyMotionUnits, mm: 'Перемещение(мил)'}
            : legacy
              ? legacyMotionUnits
              : motionUnits
    const units =
        mode === 'Phase'
            ? {PhaseDegree: legacy ? 'Град.' : 'Градусы'}
            : envelope
              ? {...baseUnits, ...(legacy ? legacyPercentUnits : percentUnits)}
              : baseUnits
    const controls = [
        {
            key: 'upperFreq',
            label: legacy
                ? 'Верхняя частота:'
                : roi
                  ? 'Нижняя граница расчёта, Гц'
                  : 'Верхняя частота, Гц',
            presets: roi
                ? []
                : envelope
                  ? calculationEnvelopeFreqs
                  : (deviceProfile?.frequencies ?? [1000]),
            frequency: true,
        },
        {
            key: 'size',
            label: legacy ? 'Длина реализации:' : 'Длина реализации',
            presets: kind === 'Signal' ? (deviceProfile?.signalSizes ?? [8192]) : calculationSizes,
            locked: full,
        },
        {
            key: 'filterFreq',
            label: legacy
                ? 'Частота фильтра:'
                : roi
                  ? 'Верхняя граница расчёта, Гц'
                  : 'Частота фильтра, Гц',
            presets: roi ? [] : calculationEnvelopeFilters,
            locked: !envelope && !roi,
            frequency: true,
        },
        {
            key: 'avgCount',
            label: legacy ? 'Число усреднений:' : 'Число усреднений',
            presets: calculationAverages,
            locked: full || (!legacy && kind === 'Signal'),
        },
    ] as const
    function choices(
        label: string,
        value: string,
        values: Record<string, string>,
        change: (value: string) => void,
        lock = false,
    ) {
        return (
            <label className={routeFunctionRow}>
                <span>{label}</span>
                <SelectField
                    aria-label={label}
                    className={selectClassName}
                    disabled={disabled || lock}
                    value={value}
                    options={Object.entries(values).map(([value, label]) => ({value, label}))}
                    onValueChange={change}
                />
            </label>
        )
    }
    const harmonicControl = () =>
        choices(
            legacy ? 'Номер гармоники:' : 'Номер гармоники',
            String(body.harmonicNo ?? 1),
            harmonics,
            (value) => onChange({...body, harmonicNo: Number(value)}),
        )
    const setpointControls = (phase: boolean) =>
        (phase
            ? (['upperFreq', 'filterFreq'] as const)
            : (['warnLimit', 'alarmLimit'] as const)
        ).map((key, i) => (
            <label key={key} className={routeFunctionRow}>
                {legacy ? (i ? 'Верхняя:' : 'Нижняя:') : i ? 'Верхняя уставка' : 'Нижняя уставка'}
                <Input
                    className={controlTypography}
                    type="number"
                    step="any"
                    value={body[key] ?? ''}
                    onChange={(e) =>
                        onChange({
                            ...body,
                            [key]:
                                e.target.value === ''
                                    ? phase
                                        ? ''
                                        : null
                                    : e.target.valueAsNumber,
                        })
                    }
                />
            </label>
        ))
    const [upperFrequency, size, filterFrequency, average] = controls
    function numericField(row: (typeof controls)[number]) {
        const locked = disabled || ('locked' in row && row.locked)
        const exact = body[row.key] ?? ''
        const preset = deviceFields
            ? deviceFields.presets[row.key]
            : (row.presets.find((v) => v >= Number(exact)) ?? row.presets.at(-1))
        const withExact = (value: number | '') => ({
            ...body,
            [row.key]: value,
            ...(row.key === 'upperFreq' && {
                frequencyBand: Number(value) > 1000 ? 'High' : 'Low',
            }),
        })
        return (
            <div className={routeFunctionRow}>
                <label htmlFor={id + row.key}>{row.label}</label>
                <div className={row.presets.length > 0 ? routeFunctionPair : undefined}>
                    {row.presets.length > 0 && (
                        <SelectField
                            aria-label={'Варианты: ' + row.label}
                            className={selectClassName}
                            disabled={locked}
                            value={String(preset ?? '')}
                            options={row.presets.map((value) => ({
                                value: String(value),
                                label: legacy && 'frequency' in row ? `${value} Гц` : String(value),
                            }))}
                            onValueChange={(value) => {
                                const selected = Number(value)
                                const next = withExact(selected)
                                if (deviceFields) deviceFields.choosePreset(row.key, selected, next)
                                else onChange(next)
                            }}
                        />
                    )}
                    <Input
                        id={id + row.key}
                        className={controlTypography}
                        type="number"
                        disabled={locked}
                        value={exact}
                        step={row.key === 'filterFreq' && !legacy ? 'any' : 1}
                        onChange={(e) =>
                            onChange(withExact(e.target.value === '' ? '' : e.target.valueAsNumber))
                        }
                    />
                </div>
            </div>
        )
    }
    return (
        <section className={cn(routeFunctionPanel, !legacy && 'space-y-4')}>
            <h2 id={id + 'heading'} className={routeFunctionHeading}>
                {adding
                    ? 'Введите параметры для добавляемой функции'
                    : legacy
                      ? 'Параметры функции расчета.'
                      : `Опора ${body.fulcrumNo} · ${directionLabel(body.direction)} · Параметры функции расчёта`}
            </h2>
            <fieldset
                disabled={disabled}
                aria-labelledby={id + 'heading'}
                className="grid min-w-0 gap-2"
            >
                {(legacy || adding) && (
                    <div className={routeFunctionRow}>
                        <label htmlFor={id + 'route-name'}>Имя в маршруте :</label>
                        <Input
                            id={id + 'route-name'}
                            className={controlTypography}
                            readOnly
                            value={calculationFunctionRouteName(body, family)}
                        />
                    </div>
                )}
                {choices('Тип измерения', kind, calculationKinds, (value) =>
                    changeMode(value, value === 'Scalar' ? 'RMS' : 'Ordinary'),
                )}
                {choices(
                    'Режим измерения',
                    mode,
                    scalar ? (legacy ? legacyScalarModes : scalarModes) : spectrumModes,
                    (value) => changeMode(kind, value),
                    kind === 'Signal',
                )}
                <fieldset
                    aria-label="Единицы измерения и частоты"
                    className={cn(
                        routeFunctionFrequencyGroup,
                        '-mx-3 border-0 ring-1 ring-gray-10',
                    )}
                >
                    {choices(
                        legacy ? 'Единицы измер.:' : 'Единицы измерения',
                        body.units ?? '',
                        units,
                        (value) => onChange({...body, units: value}),
                        full,
                    )}
                    {legacy && !scalar && (
                        <div className={routeFunctionRow}>
                            <div className={cn(routeFunctionPair, '@md:col-start-2')}>
                                <span className="col-start-2">Точное значение:</span>
                            </div>
                        </div>
                    )}
                    {(!scalar || (!legacy && roi)) && numericField(upperFrequency)}
                    {(!scalar || (!legacy && roi)) && numericField(filterFrequency)}
                </fieldset>
                {!scalar && numericField(size)}
                {!scalar && numericField(average)}
                {legacy && scalar && (
                    <fieldset aria-labelledby={id + 'limits'} className="min-w-0 space-y-3">
                        <h3 id={id + 'limits'} className="text-sm font-medium">
                            {roi ? 'Границы расчета оборотной частоты' : 'Уставки'}
                        </h3>
                        {roi && harmonicControl()}
                        {setpointControls(roi)}
                    </fieldset>
                )}
                {!legacy && roi && harmonicControl()}
                {!legacy && scalar && !roi && setpointControls(false)}
                <label htmlFor={id + 'comment'} className={routeFunctionRow}>
                    {legacy ? 'Комментарий:' : 'Комментарий'}
                    <Input
                        id={id + 'comment'}
                        className={controlTypography}
                        value={calculationComment(body.comment)}
                        onChange={(e) => onChange({...body, comment: `;${e.target.value}|`})}
                    />
                </label>
            </fieldset>
        </section>
    )
}
