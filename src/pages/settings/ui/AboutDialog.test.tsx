import {render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, it, vi} from 'vitest'

import {version} from '../../../../package.json'
import {AboutDialog} from './AboutDialog'

it('показывает назначение программы, версию текущей сборки и контакты правообладателя', () => {
    render(<AboutDialog open onOpenChange={vi.fn<(open: boolean) => void>()} />)
    const dialog = screen.getByRole('dialog', {name: 'О программе'})
    expect(dialog).toHaveAccessibleDescription('Система диагностирования вращающего оборудования')
    expect(dialog).toHaveTextContent(`Версия ${version}`)
    expect(dialog).toHaveTextContent('АО «ПРОМСЕРВИС».')
    expect(dialog).toHaveTextContent('Все права защищены 1996–2026')
    expect(dialog).toHaveTextContent(
        '433502, Россия, Ульяновская область, г. Димитровград, ул. 50 лет Октября, 112',
    )
    expect(dialog).toHaveTextContent('(84235) 4-58-32, 4-47-72')
    const about = within(dialog)
    for (const link of about.getAllByRole('link')) {
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    }
    expect(about.getByRole('link', {name: 'vibro.promservis.ru'})).toHaveAttribute(
        'href',
        'https://vibro.promservis.ru',
    )
    expect(about.getByRole('link', {name: 'diagnost@promservis.ru'})).toHaveAttribute(
        'href',
        'mailto:diagnost@promservis.ru',
    )
    expect(about.queryByRole('button', {name: 'Отмена'})).not.toBeInTheDocument()
})

it.each(['ОК', 'Закрыть'])('кнопка «%s» закрывает управляемое окно', async (name) => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn<(open: boolean) => void>()
    const view = render(<AboutDialog open onOpenChange={onOpenChange} />)
    await user.click(screen.getByRole('button', {name}))
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
    view.rerender(<AboutDialog open={false} onOpenChange={onOpenChange} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
