import {ChartControlsHelp} from '@/shared/ui/chart-controls-help'

import type {SignalGroupShortcuts} from '../../model/spectra'

/** Подсказывает действия для текущего графика сигнала и видимых панелей. */
export function AcousticChartHelp({
    canZoom,
    group,
    spectrum = false,
}: {
    canZoom: boolean
    group?: SignalGroupShortcuts
    spectrum?: boolean
}) {
    const controls: [string, string][] = []
    if (canZoom) {
        controls.push(
            ['Щелчок', 'Переместить активный маркер'],
            ['← / →', 'Переместить маркер или подтверждённую зону на один шаг'],
            ['Ctrl + ← / →', 'Переместить маркер или подтверждённую зону на десять шагов'],
            ['Home / End', 'Первая или последняя видимая точка'],
            [
                'Двойной щелчок / Enter',
                'Подтвердить границу и открыть участок после выбора правой границы',
            ],
            [
                'Колесо мыши',
                spectrum
                    ? 'Масштаб верхнего графика по горизонтали'
                    : 'Масштаб по горизонтали вокруг указателя',
            ],
            [
                'Левая кнопка: перетаскивание',
                spectrum ? 'Сдвинуть участок на верхнем графике' : 'Сдвинуть увеличенный участок',
            ],
            ['Page Up / Page Down', 'Сдвинуть увеличенный участок'],
        )
    }
    if (!spectrum || canZoom)
        controls.push(
            ['↑ / ↓', 'Приблизить или отдалить по вертикали'],
            ['Ctrl + левая / правая кнопка', 'Приблизить или отдалить по вертикали'],
        )
    controls.push(['Esc', 'Сбросить диапазон. Следующее нажатие сбрасывает масштаб всех графиков'])
    if (group?.switchChart) controls.push(['F6 / Shift + F6', 'Перевести фокус на другой график'])
    if (group?.selectCurve) controls.push(['Ctrl + ↑ / ↓', 'Переключить активную запись'])
    if (group) controls.push(['Alt + K', 'Скрыть или открыть легенду'])
    return (
        <ChartControlsHelp
            wide
            controls={controls}
            description="Клавиши работают, когда график в фокусе."
        />
    )
}
