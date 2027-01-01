import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {CoverageDecision} from '../api/std500-calculation-change'
import {
    calculationStandardDeviceLabel,
    hasDeviceCalculationProfile,
    type CalculationStandardFamily,
} from '../model/calculation-standard-family'
import {deviceCalculationProfiles} from '../model/device-calculation-fields'

/** Предлагает согласовать измерительный сигнал, продолжить без привязки или вернуться к форме. */
export function Std500CoverageDialog({
    coverage,
    family = 'STD500',
    staging = false,
    cancel,
    save,
}: {
    coverage: {
        requiredFrequency: number
        requiredDuration: number
        canAddSignal: boolean
        reason?: string
        coveringSignalUpperFreq?: number
        coveringSignalSize?: number
    }
    family?: CalculationStandardFamily
    staging?: boolean
    cancel: () => void
    save: (decision: CoverageDecision) => void
}) {
    const device = calculationStandardDeviceLabel(family)
    const continuePrompt = staging ? 'Продолжить без привязки?' : 'Сохранить функцию без привязки?'
    const profile = hasDeviceCalculationProfile(family)
        ? deviceCalculationProfiles[family]
        : undefined
    const preset = profile?.frequencies.find((freq) => freq >= coverage.requiredFrequency)
    const maxFreq = profile?.frequencies.at(-1)
    const maxSize = profile?.signalSizes.at(-1) ?? 0
    const requiredSize = preset === undefined ? 0 : preset * coverage.requiredDuration
    const limit =
        !profile || coverage.canAddSignal || coverage.reason
            ? undefined
            : preset === undefined
              ? `Прибор не поддерживает расчет сигнала ${coverage.requiredFrequency} Гц. Максимальная доступная частота - ${maxFreq} Гц.`
              : requiredSize > maxSize
                ? `Прибор не поддерживает расчет сигнала ${preset} Гц с достаточным размером реализации. Требуется ${Math.trunc(requiredSize)} линий. Максимально доступно - ${maxSize} линий.`
                : undefined
    const legacyAdd = !!profile && coverage.canAddSignal
    const falconAdd = legacyAdd && family === 'FALCON'
    const title = legacyAdd
        ? `В маршруте измерений не задан сигнал, достаточный для расчета акустики. Добавить его (${coverage.coveringSignalUpperFreq} Гц, ${coverage.coveringSignalSize} линий)?`
        : limit
          ? 'Продолжить добавление?'
          : 'Нет подходящего измерительного сигнала'
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) cancel()
            }}
        >
            <DialogContent {...(falconAdd && {'aria-describedby': undefined})}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    {limit ? (
                        <DialogDescription>{limit}</DialogDescription>
                    ) : !falconAdd ? (
                        <DialogDescription>
                            {coverage.requiredFrequency > 0 &&
                                `Требуемая верхняя частота — ${coverage.requiredFrequency.toLocaleString('ru-RU')} Гц. `}
                            {coverage.requiredDuration > 0 &&
                                `Требуемая длительность записи — ${coverage.requiredDuration.toLocaleString('ru-RU', {maximumSignificantDigits: 5})} с. `}
                            {!legacyAdd &&
                                (coverage.canAddSignal
                                    ? `Добавить в измерительный маршрут сигнал ${device} на той же опоре и в том же направлении (1000 Гц, 8192 отсчёта)?`
                                    : coverage.reason === 'SLOT_OCCUPIED'
                                      ? `На этой опоре место для сигнала в выбранном направлении уже занято. ${continuePrompt}`
                                      : coverage.reason === 'MEASURE_ROUTE_INCOMPATIBLE'
                                        ? `Состав измерительного маршрута не соответствует текущей конфигурации агрегата. ${continuePrompt}`
                                        : `Подходящий сигнал ${device} добавить нельзя. ${continuePrompt}`)}
                        </DialogDescription>
                    ) : null}
                </DialogHeader>
                <DialogFooter className="sm:flex-wrap">
                    <Button variant="outline" onClick={cancel}>
                        Отмена
                    </Button>
                    <Button
                        variant={coverage.canAddSignal ? 'outline' : 'default'}
                        onClick={() => save('unbound')}
                    >
                        {legacyAdd
                            ? 'Нет'
                            : limit
                              ? 'ОК'
                              : staging
                                ? 'Продолжить без привязки'
                                : 'Сохранить без привязки'}
                    </Button>
                    {coverage.canAddSignal && (
                        <Button onClick={() => save('addSignal')}>
                            {legacyAdd
                                ? 'Да'
                                : staging
                                  ? 'Добавить сигнал и продолжить'
                                  : 'Добавить сигнал и сохранить'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
