/** @vitest-environment jsdom */
import {fireEvent, render, screen, within} from '@testing-library/react'
import {expect, it, vi} from 'vitest'

import type {SpectraEntry} from '@/features/measurement-selection'

import {SpectrumLegend} from './SpectrumLegend'
import {SpectrumSidePanel} from './SpectrumSidePanel'

it('показывает заголовок, строки с сохранённым выбором и закрывает боковую панель', () => {
    const onClose = vi.fn<() => void>()
    const onSelectEntry = vi.fn<(key: string) => void>()

    const entry: SpectraEntry = {
        key: 'record',
        uid: 3,
        aggregateName: 'Насос',
        pointNo: 1,
        sourcePointNo: 1,
        period: {
            source: 'archive',
            ts: '2026-12-08T10:00:00Z',
            objectIdKnown: true,
            objectId: null,
        },
        source: 'archive',
        recordId: 1,
        recordKind: 'vector',
        direction: 1,
        devType: 1,
        acsType: 1,
        acsMode: 0,
        units: 1,
        scale: 0,
        upperFreq: 1000,
        lowHigh: null,
        sourceComment: '',
        value: null,
    }

    render(
        <SpectrumSidePanel
            id="legend"
            title="Условные обозначения"
            label="Легенда спектров"
            onClose={onClose}
        >
            <SpectrumLegend
                rows={[{key: 'record', color: '#004c99', label: 'Насос · 01: спектр', entry}]}
                activeKey="record"
                onSelectEntry={onSelectEntry}
            />
        </SpectrumSidePanel>,
    )

    const panel = within(screen.getByRole('complementary', {name: 'Легенда спектров'}))
    expect(panel.getByRole('heading', {name: 'Условные обозначения'})).toBeVisible()
    expect(panel.getByText('Агрегат')).toBeVisible()
    expect(panel.getByText('Опора')).toBeVisible()
    expect(panel.getByText('Дата')).toBeVisible()
    const rows = within(panel.getByRole('list', {name: 'Кривые выбранных спектров'}))
    const row = rows.getByRole('button', {name: 'Насос · 01: спектр'})
    expect(within(row).getByText('Насос')).toBeVisible()
    expect(within(row).getByText('1')).toBeVisible()
    expect(within(row).getByText('08.12.2026 10:00:00')).toBeVisible()
    expect(row).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(row)
    expect(onSelectEntry).toHaveBeenCalledWith('record')
    fireEvent.click(panel.getByRole('button', {name: 'Закрыть панель «Условные обозначения»'}))
    expect(onClose).toHaveBeenCalledOnce()
})
