import {userParameterContract} from '@/entities/catalog'

import {detailRecord, detailText} from '../utils/utils'
import {frequencyOptions, spectrumOptions, unitOptions} from './diagnostic-parameter-options'

export const defaultParameterFlags = {
    frequency: 'All',
    spectrumType: 'Ordinary',
    units: 'Accel',
    directions: ['Vert', 'Horz'],
    temperatureUnit: 'None',
    leftUseFrequency: true,
    rightUseFrequency: true,
    halfZone: false,
    noLeftExtension: false,
    noRightExtension: false,
    averageWide: false,
    peakMatchHarmonic: false,
    ratioWide: false,
    noAmplitudeCheck: false,
}

/** Читает настройки из битовых флагов CRDiagParam, контракта v1 или полей View. */
export function readParameterFlags(d: Record<string, unknown>) {
    const processor = detailRecord(d.processor)
    const flags = detailRecord(d.flags)
    // У installVibration нет бита типа спектра. Карточка оставляет поле пустым,
    // а мастер, как ParamWizPage3::OnInitDialog, показывает «Прямые» по умолчанию.
    const automaticSpectrum =
        d.contract === userParameterContract &&
        d.processorScheme === 2 &&
        flags.spectrumType === 'Any'
    const directions = detailRecord(d.directions)
    const processing = detailRecord(d.processingFeatures)
    const raw = detailText(processor.flags32)
    const packed = raw && Number.isInteger(Number(raw)) ? Number(raw) : undefined
    // Значения масок из Shared/DiagParam.idl.
    const bit = (mask: number) => (packed === undefined ? undefined : (packed & mask) !== 0)
    const bool = (typed: unknown, extension: unknown, mask: number) =>
        typeof typed === 'boolean' ? typed : typeof extension === 'boolean' ? extension : bit(mask)
    const choice = (
        values: {value: string; label: string}[],
        typed: unknown,
        extension: unknown,
        decoded?: string,
    ) => {
        const value = detailText(typed) || detailText(extension)
        return (
            values.find((option) => option.value === value || option.label === value)?.value ||
            value ||
            decoded
        )
    }
    const legacyFrequencies: Record<string, string> = {
        'только НЧ': 'Low',
        'сначала НЧ, если их нет - ВЧ': 'LowHigh',
        'сначала ВЧ, если их нет - НЧ': 'HighLow',
        'только ВЧ': 'High',
    }
    const extensionFrequency = detailText(d.frequency)
    const directionFlags = [
        ['Vert', bool(undefined, directions.verticalR1, 0x20000)],
        ['Horz', bool(undefined, directions.horizontalR2, 0x40000)],
        ['Axial', bool(undefined, directions.axial, 0x80000)],
    ] as const
    return {
        frequency: choice(
            frequencyOptions,
            flags.frequency,
            legacyFrequencies[extensionFrequency] ?? extensionFrequency,
            packed === undefined ? undefined : frequencyOptions.find((_, i) => bit(1 << i))?.value,
        ),
        spectrumType: choice(
            spectrumOptions,
            automaticSpectrum ? undefined : flags.spectrumType,
            d.spectrumType,
            bit(0x10000) ? 'Rounded' : bit(0x100) ? 'Full' : bit(0x8000) ? 'Ordinary' : undefined,
        ),
        units: choice(
            unitOptions,
            flags.units,
            d.unit,
            packed === undefined
                ? undefined
                : bit(0x100000)
                  ? 'Speed'
                  : bit(0x200000)
                    ? 'Shift'
                    : 'Accel',
        ),
        directions: Array.isArray(flags.directions)
            ? flags.directions.flatMap((direction) =>
                  typeof direction === 'string' ? [direction] : [],
              )
            : directionFlags.some(([, enabled]) => enabled !== undefined)
              ? directionFlags.flatMap(([direction, enabled]) => (enabled ? [direction] : []))
              : undefined,
        temperatureUnit:
            detailText(flags.temperatureUnit) ||
            (bit(0x400000) ? 'Celsius' : bit(0x800000) ? 'Fahrenheit' : undefined),
        leftUseFrequency: bool(
            flags.leftUseFrequency,
            typeof d.interestCenterInChannels === 'boolean'
                ? !d.interestCenterInChannels
                : undefined,
            0x20,
        ),
        rightUseFrequency: bool(
            flags.rightUseFrequency,
            typeof d.interestHalfWidthInChannels === 'boolean'
                ? !d.interestHalfWidthInChannels
                : undefined,
            0x40,
        ),
        halfZone: bool(
            flags.halfZone,
            d.zoneInputMode === 'centerHalfWidth'
                ? true
                : d.zoneInputMode === 'borders'
                  ? false
                  : undefined,
            0x80,
        ),
        noLeftExtension: bool(flags.noLeftExtension, processing.doNotExpandLeft, 0x200),
        noRightExtension: bool(flags.noRightExtension, processing.doNotExpandRight, 0x400),
        averageWide: bool(flags.averageWide, processing.avgBoundaries, 0x800),
        peakMatchHarmonic: bool(flags.peakMatchHarmonic, processing.peakHarmonics, 0x1000),
        ratioWide: bool(flags.ratioWide, processing.ratioInZone, 0x2000),
        noAmplitudeCheck: bool(flags.noAmplitudeCheck, processing.noAmplitudeThresholdForR, 0x4000),
    }
}
