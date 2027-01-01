import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import {useRef, useState} from 'react'
import {expect, test, vi} from 'vitest'

import {useSpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import {useSpectrumScales} from '../../hooks/useSpectrumScales'
import {SpectrumOverviewPlot} from './SpectrumOverviewPlot'

const viewport = vi.hoisted(() => vi.fn<(range: unknown) => void>())
vi.mock('../../hooks/useSpectrumOverviewChart', () => ({
    useSpectrumOverviewChart: (...args: unknown[]) => {
        viewport(args[5])
        return useRef(null)
    },
}))

test('PageDown сдвигает только обзор, сохраняет ширину и обрабатывает края', async () => {
    function Charts() {
        const markers = useSpectrumMarkers(20)
        const scales = useSpectrumScales()
        const [factor, setFactor] = useState(1)
        const [count, setCount] = useState(11)
        return (
            <>
                <button onClick={() => scales.showDetail({start: 20 * factor, end: 40 * factor})}>
                    Участок
                </button>
                <button
                    onClick={() => {
                        scales.rescale(0.1)
                        markers.rescale(0.1)
                        setFactor(0.1)
                    }}
                >
                    F0
                </button>
                <button onClick={scales.showFullFrequency}>Полная шкала</button>
                <button onClick={() => setCount(6)}>Укоротить</button>
                <button onClick={() => setCount(2)}>Очень коротко</button>
                <button onClick={() => setCount(11)}>Вернуть</button>
                <output aria-label="Верхняя шкала">{JSON.stringify(scales.frequencyZoom)}</output>
                <output aria-label="Верхний маркер">{markers.left}</output>
                <output aria-label="Масштаб Y">{scales.amplitudeFactor}</output>
                <SpectrumOverviewPlot
                    display={{view: '2D', fill: 'Без заливки', activeKey: 'a', spacing: 12}}
                    curves={[
                        {
                            key: 'a',
                            color: '#123456',
                            step: 10 * factor,
                            data: Array.from({length: count}, (_, i) => [i * 10 * factor, i]),
                        },
                    ]}
                    amplitudeLabel="Амплитуда"
                    markers={markers}
                    scales={scales}
                />
            </>
        )
    }
    render(<Charts />)
    const lower = screen.getByRole('slider', {name: 'Маркер выбранных спектров'})
    lower.focus()
    expect(fireEvent.keyDown(lower, {key: 'PageDown'})).toBe(true)
    fireEvent.click(screen.getByRole('button', {name: 'Участок'}))
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith({start: 20, end: 40}))
    const upperBefore = screen.getByLabelText('Верхняя шкала').textContent
    expect(lower).toHaveAttribute('aria-keyshortcuts', expect.stringContaining('PageDown'))
    expect(fireEvent.keyDown(lower, {key: 'PageDown'})).toBe(false)
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith({start: 30, end: 50}))
    expect(screen.getByLabelText('Верхняя шкала')).toHaveTextContent(upperBefore!)
    expect(lower).toHaveFocus()
    expect(screen.getByLabelText('Верхний маркер')).toHaveTextContent('20')
    expect(screen.getByLabelText('Масштаб Y')).toHaveTextContent('1')
    for (let i = 0; i < 10; i++) fireEvent.keyDown(lower, {key: 'PageDown'})
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith({start: 80, end: 100}))
    expect(fireEvent.keyDown(lower, {key: 'PageDown'})).toBe(false)
    expect(fireEvent.keyDown(lower, {key: 'PageUp'})).toBe(false)
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith({start: 70, end: 90}))
    fireEvent.click(screen.getByRole('button', {name: 'Укоротить'}))
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith({start: 30, end: 50}))
    fireEvent.click(screen.getByRole('button', {name: 'Вернуть'}))
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith({start: 30, end: 50}))
    expect(screen.getByLabelText('Верхняя шкала')).toHaveTextContent(upperBefore!)
    fireEvent.click(screen.getByRole('button', {name: 'F0'}))
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith({start: 3, end: 5}))
    fireEvent.click(screen.getByRole('button', {name: 'Очень коротко'}))
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith(undefined))
    fireEvent.click(screen.getByRole('button', {name: 'Вернуть'}))
    fireEvent.click(screen.getByRole('button', {name: 'Участок'}))
    await waitFor(() => expect(viewport).toHaveBeenLastCalledWith({start: 2, end: 4}))
    fireEvent.click(screen.getByRole('button', {name: 'Полная шкала'}))
    expect(fireEvent.keyDown(lower, {key: 'PageUp'})).toBe(true)
})

test('обзор сдвигает обе границы на десять шагов и сохраняет ширину у края', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    function Overview() {
        const markers = useSpectrumMarkers(0)
        const scales = useSpectrumScales()
        return (
            <>
                <output aria-label="Координата">{markers.left}</output>
                <SpectrumOverviewPlot
                    display={{view: '2D', fill: 'Без заливки', activeKey: 'a', spacing: 12}}
                    curves={[
                        {
                            key: 'a',
                            color: '#123456',
                            step: 0.1,
                            data: Array.from({length: 13}, (_, i) => [i * 0.1, i]),
                        },
                    ]}
                    amplitudeLabel="Амплитуда"
                    markers={markers}
                    scales={scales}
                />
            </>
        )
    }
    render(<Overview />)
    const lower = screen.getByRole('slider', {name: 'Маркер выбранных спектров'})
    for (const key of ['Enter', 'ArrowRight', 'ArrowRight', 'Enter'])
        fireEvent.keyDown(lower, {key})
    fireEvent.keyDown(lower, {key: 'ArrowRight', ctrlKey: true})
    expect(viewport).toHaveBeenLastCalledWith({start: 1, end: 12 * 0.1})
    fireEvent.keyDown(lower, {key: 'ArrowRight', repeat: true})
    expect(viewport).toHaveBeenLastCalledWith({start: 1, end: 12 * 0.1})
    fireEvent.keyDown(lower, {key: 'ArrowLeft', ctrlKey: true})
    expect(viewport).toHaveBeenLastCalledWith({start: 0, end: 0.2})
    for (let i = 0; i < 10; i++) fireEvent.keyDown(lower, {key: 'ArrowRight', repeat: true})
    expect(viewport).toHaveBeenLastCalledWith({start: 1, end: 12 * 0.1})
    expect(screen.getByLabelText('Координата')).toHaveTextContent(/^1$/)
    vi.restoreAllMocks()
})
