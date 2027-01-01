import {render, screen} from '@testing-library/react'
import {useRef} from 'react'
import {expect, test, vi} from 'vitest'

import {useSpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import {useSpectrumScales} from '../../hooks/useSpectrumScales'
import {SpectrumChart} from './SpectrumChart'
import {SpectrumOverviewPlot} from './SpectrumOverviewPlot'
import {SpectrumStatistics} from './SpectrumStatistics'

vi.mock('../../hooks/useSpectrumChart', () => ({
    useSpectrumChart: () => ({
        container: useRef(null),
        resetFrequencyZoom: () => {},
        cursorRange: () => ({minimum: 0, maximum: 0, step: 1}),
        isCoordinateVisible: () => true,
        viewport: {start: 0, end: 0},
        zoomEnabled: false,
    }),
}))
vi.mock('../../hooks/useSpectrumOverviewChart', () => ({
    useSpectrumOverviewChart: () => useRef(null),
}))

test('значения маркеров двух графиков и сигнала показываются с нужной точностью и единицами', () => {
    function Charts({relative = false}: {relative?: boolean}) {
        const markers = useSpectrumMarkers(0.009999)
        const scales = useSpectrumScales()
        const series = {
            axisUnit: 'Hz' as const,
            origin: 0.009999,
            step: 1,
            amplitudes: new Float32Array([-0.000004]),
        }
        return (
            <>
                <SpectrumChart
                    series={series}
                    recordName="спектра"
                    amplitudeLabel="Амплитуда"
                    unit="мм/с"
                    isSignal={false}
                    fillPanel={false}
                    relativeFrequency={relative}
                    linkedMarkers={markers}
                    scales={scales}
                />
                <SpectrumOverviewPlot
                    relativeFrequency={relative}
                    display={{view: '2D', fill: 'Без заливки', activeKey: 'a', spacing: 12}}
                    curves={[
                        {
                            key: 'a',
                            color: '#123456',
                            step: 1,
                            data: [
                                [0.009999, 1],
                                [1.009999, 2],
                            ],
                        },
                    ]}
                    amplitudeLabel="Амплитуда"
                    markers={markers}
                    scales={scales}
                />
                <SpectrumChart
                    series={{...series, axisUnit: 'ms'}}
                    recordName="сигнала"
                    amplitudeLabel="Амплитуда"
                    unit="м/с²"
                    isSignal
                    fillPanel={false}
                />
            </>
        )
    }
    const view = render(<Charts />)
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('0,01 Гц')
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent(
        '-4e-6 мм/с',
    )
    expect(screen.getByRole('status', {name: 'Левый маркер выбранных спектров'})).toHaveTextContent(
        '0,01 Гц',
    )
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('0,01 мс')
    expect(screen.getByLabelText('Текущая точка сигнала')).toHaveTextContent('-4e-6 м/с²')
    view.rerender(<Charts relative />)
    expect(screen.getByRole('status', {name: 'Левый маркер спектра'})).toHaveTextContent('0,01 F₀')
    expect(screen.getByRole('status', {name: 'Левый маркер выбранных спектров'})).toHaveTextContent(
        '0,01 F₀',
    )
})

test('в детализации дополнительная точка ограничивает правую границу индексом последней линии спектра', () => {
    const series = {
        axisUnit: 'Hz' as const,
        origin: 0,
        step: 1,
        amplitudes: Float32Array.of(1, 2, 3, 4, 99),
    }
    render(
        <SpectrumStatistics
            series={series}
            upperFrequency={4}
            units={2}
            left={0}
            right={4}
            detail={{start: 0, end: 4}}
        />,
    )
    expect(screen.getByLabelText('Показатели спектра')).toHaveTextContent(
        /СКЗ\s*3,122\s*Среднее\s*2$/,
    )
})
