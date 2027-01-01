import {fireEvent, render, screen, cleanup} from '@testing-library/react'
import {afterEach, expect, it} from 'vitest'

import {useActiveAnalyzer} from '../model/context'
import {ActiveAnalyzerProvider} from './ActiveAnalyzerProvider'

function Probe() {
    const [analyzer, setAnalyzer] = useActiveAnalyzer()
    return (
        <button onClick={() => setAnalyzer({id: 'type:1', name: 'Прибор', model: 'Модель'})}>
            {analyzer?.name ?? 'Нет'}
        </button>
    )
}

afterEach(() => {
    cleanup()
    localStorage.clear()
})

it('восстанавливает выбор для пользователя и не переносит его другому', () => {
    const view = render(
        <ActiveAnalyzerProvider userId={1}>
            <Probe />
        </ActiveAnalyzerProvider>,
    )
    fireEvent.click(screen.getByRole('button'))
    view.unmount()
    const other = render(
        <ActiveAnalyzerProvider userId={2}>
            <Probe />
        </ActiveAnalyzerProvider>,
    )
    expect(screen.getByRole('button')).toHaveTextContent('Нет')
    other.unmount()
    render(
        <ActiveAnalyzerProvider userId={1}>
            <Probe />
        </ActiveAnalyzerProvider>,
    )
    expect(screen.getByRole('button')).toHaveTextContent('Прибор')
})
