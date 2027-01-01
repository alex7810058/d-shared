import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen} from '@testing-library/react'
import {expect, test, vi} from 'vitest'

import {loadAggregateScheme} from '@/entities/aggregate'
import {queryKeys} from '@/shared/api'

import {DiagnosisScheme} from './DiagnosisScheme'

test('на схеме диагноза видны значки и выноски без подсветки областей', async () => {
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const images = {functional: '/scheme.png', cinematic: ''}
    const scheme = await loadAggregateScheme(
        12,
        [
            {
                id: 12,
                name: 'Насос',
                deleted_at: null,
                blocks: [],
                shafts: [],
                fulcrums: [{id: 'f1', number: 1, placement: {functional: '(10%, 10%)(30%, 30%)'}}],
                bearings: [
                    {id: 'b1', fulcrum: 'f1', kind: 'rolling'},
                    {id: 'b2', fulcrumId: 'f1', kind: 'rolling'},
                ],
                transmissions: [],
            },
        ],
        images,
    )
    client.setQueryData(queryKeys.home.aggregateScheme(12), scheme)
    const bounds = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(0, 0, 200, 100))
    try {
        const show = (diagnosisKey: string, calculating = false) => (
            <QueryClientProvider client={client}>
                <DiagnosisScheme
                    uid={12}
                    diagnosisKey={diagnosisKey}
                    calculating={calculating}
                    blocks={[
                        {
                            name: 'Блок',
                            defects: [
                                {
                                    name: 'Без цели',
                                    probability: 80,
                                    probabilityLevel: 2,
                                    strength: 2,
                                    strengthLevel: 2,
                                    parameters: [],
                                },
                                {name: 'Без уровней', probability: 80, strength: 2, parameters: []},
                                {
                                    name: 'Износ подшипника',
                                    schemeTarget: {kind: 'fulcrum', id: 'f1'},
                                    probability: 80,
                                    probabilityLevel: 2,
                                    strength: 2,
                                    strengthLevel: 2,
                                    parameters: [],
                                },
                            ],
                        },
                    ]}
                    vibrations={[{fulcrumNumber: 1, direction: 'В', value: 1.25}]}
                />
            </QueryClientProvider>
        )
        const {rerender, container} = render(show('first'))
        const image = screen.getByAltText('Функциональная схема')
        Object.defineProperties(image, {naturalWidth: {value: 200}, naturalHeight: {value: 100}})
        fireEvent.load(image)

        expect(screen.getByRole('button', {name: /Износ подшипника/})).toBeInTheDocument()
        expect(screen.getByLabelText('Выноска опоры 1')).toHaveTextContent('1 К')
        expect(screen.getByLabelText('Выноска опоры 1')).toHaveTextContent('1,25')
        expect(screen.getByText('В 1,25').parentElement).toHaveClass('text-sm', 'leading-tight')
        expect(screen.queryByLabelText(/^Область опоры/)).not.toBeInTheDocument()
        expect(container.textContent).not.toMatch(
            /положение части значков|недостаточно данных для выбора значка/,
        )
        const marker = () => container.querySelector('[class*=animate-diagnosis-scheme-blink]')
        expect(marker()).toBeInTheDocument()
        rerender(show('first', true))
        expect(marker()).toBeNull()
        rerender(show('second'))
        expect(marker()).toBeInTheDocument()
        fireEvent.keyDown(screen.getByRole('button', {name: /Износ подшипника/}), {key: 'Escape'})
        expect(marker()).toBeNull()
        rerender(show('third'))
        expect(marker()).toBeInTheDocument()
    } finally {
        bounds.mockRestore()
        client.clear()
    }
})
