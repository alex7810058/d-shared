import type {CSSProperties} from 'react'

import type {AppearanceSettings} from '@/entities/application-settings'

/** Переводит размер из пунктов шрифтового диалога в экранные пиксели для графика. */
function getAcousticFont(appearance: AppearanceSettings) {
    return {
        fontFamily: `${JSON.stringify(appearance.fontFamily)}, Arial, sans-serif`,
        fontSize: (appearance.fontSize * 96) / 72,
        fontWeight: appearance.bold ? 'bold' : 'normal',
        fontStyle: appearance.italic ? 'italic' : 'normal',
    } as const
}

/** В Legacy поля X и Y меняют цвет, название границы всегда неактивно, опора имеет фон графика. */
export function getSpectrumLabelStyles(appearance?: AppearanceSettings) {
    if (!appearance) return undefined
    const decoration = [appearance.underline && 'underline', appearance.strikeout && 'line-through']
    const font: CSSProperties = {
        ...getAcousticFont(appearance),
        fontSize: `${appearance.fontSize}pt`,
        lineHeight: 'normal',
        textDecoration: decoration.filter(Boolean).join(' ') || 'none',
    }
    return {
        active: {
            ...font,
            backgroundColor: appearance.activeLabelBackground,
            color: appearance.activeLabelText,
        },
        inactive: {
            ...font,
            backgroundColor: appearance.inactiveLabelBackground,
            color: appearance.inactiveLabelText,
        },
        heading: {...font, backgroundColor: appearance.spectrumBackground},
    }
}

/** Выбирает цвет заливки под спектром из профиля или темы приложения. */
export function getSpectrumFillColor(element: HTMLElement, appearance?: AppearanceSettings) {
    return (
        appearance?.spectrumBackground ||
        getComputedStyle(element).getPropertyValue('--surface').trim() ||
        '#fff'
    )
}

/** Возвращает стили подписей и сетки акустических графиков из токенов интерфейса. */
export function getAcousticAxisStyle(
    element: HTMLElement | null,
    showGrid = true,
    appearance?: AppearanceSettings,
) {
    const theme = element && getComputedStyle(element)
    const text = {
        color: theme?.getPropertyValue('--gray-60').trim() || '#666666',
        fontFamily: theme?.getPropertyValue('--type-ui').trim() || 'Inter, sans-serif',
        fontSize: 12,
        ...(appearance && getAcousticFont(appearance)),
    }
    const grid = {
        axisTick: {show: false},
        axisLine: {show: false},
        splitLine: {
            show: showGrid,
            lineStyle: {
                color: theme?.getPropertyValue('--gray-10').trim() || '#e6e6e6',
                type: 'solid' as const,
                width: 1,
            },
        },
    }
    return {text, grid}
}
