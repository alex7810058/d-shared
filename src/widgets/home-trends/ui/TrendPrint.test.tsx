import {fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, it, vi} from 'vitest'

import {TrendPrint} from './TrendPrint'

vi.mock('echarts/core', () => ({
    getInstanceByDom: () => ({getDataURL: () => 'data:image/png;base64,AA=='}),
}))

it('использует выбранную ориентацию и поля при печати и убирает лист после системного диалога', async () => {
    const user = userEvent.setup()
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    const plot = document.createElement('div')
    const canvas = document.createElement('div')
    canvas.dataset.trendCanvas = ''
    plot.append(canvas)
    const line = {key: 'a', label: 'Дефект', source: {color: '#0055aa'}, upperLimit: 4}
    const {rerender} = render(<TrendPrint rows={[line]} active={line} plot={plot} />)
    await user.click(screen.getByRole('button', {name: 'Настроить печать'}))
    await user.click(screen.getByRole('combobox', {name: 'Ориентация'}))
    await user.click(await screen.findByRole('option', {name: 'Книжная'}))
    const margin = screen.getByRole('spinbutton', {name: 'Слева'})
    await user.clear(margin)
    await user.type(margin, '18')
    await user.click(screen.getByRole('button', {name: 'ОК'}))
    await user.click(screen.getByRole('button', {name: 'Предварительный просмотр печати'}))
    const preview = within(screen.getByRole('dialog'))
    expect(preview.getByText('A4 · 210 × 297 мм')).toBeVisible()
    expect(preview.getByText(/Верхняя уставка — 4/)).toBeVisible()
    expect(print).not.toHaveBeenCalled()
    const changed = {...line, upperLimit: 8}
    rerender(<TrendPrint rows={[changed]} active={changed} plot={plot} />)
    expect(preview.getByText(/Верхняя уставка — 4/)).toBeVisible()
    await user.click(preview.getByRole('button', {name: 'Печать'}))
    const sheet = document.querySelector('[data-trend-print]')!
    expect(sheet.querySelector('style')?.textContent).toContain(
        'size: 210mm 297mm; margin: 10mm 10mm 10mm 18mm',
    )
    expect(sheet).toHaveTextContent('Верхняя уставка — 4')
    fireEvent.load(sheet.querySelector('img')!)
    expect(print).toHaveBeenCalledTimes(1)
    fireEvent(window, new Event('afterprint'))
    expect(sheet).not.toBeInTheDocument()
    print.mockRestore()
})
