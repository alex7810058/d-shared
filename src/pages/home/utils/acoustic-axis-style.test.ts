import {expect, test} from 'vitest'

import {defaultAppearance} from '@/entities/application-settings'

import {getSpectrumFillColor, getSpectrumLabelStyles} from './acoustic-axis-style'

test('заливка спектра учитывает профиль, затем тему и резервный цвет', () => {
    const element = document.createElement('div')
    document.body.append(element)
    try {
        expect(getSpectrumFillColor(element)).toBe('#fff')
        element.style.setProperty('--surface', '#ffeeaa')
        expect(getSpectrumFillColor(element)).toBe('#ffeeaa')
        expect(getSpectrumFillColor(element, defaultAppearance)).toBe(
            defaultAppearance.spectrumBackground,
        )
    } finally {
        element.remove()
    }
})

test('стиль меток объединяет оба начертания, сохраняя цвет каждой области', () => {
    expect(getSpectrumLabelStyles()).toBeUndefined()
    const styles = getSpectrumLabelStyles({
        ...defaultAppearance,
        underline: true,
        strikeout: true,
        activeLabelBackground: '#112233',
        inactiveLabelBackground: '#445566',
        spectrumBackground: '#778899',
    })
    expect(styles?.active.backgroundColor).toBe('#112233')
    expect(styles?.inactive.backgroundColor).toBe('#445566')
    expect(styles?.heading.backgroundColor).toBe('#778899')
    expect(styles?.heading.textDecoration).toBe('underline line-through')
})
