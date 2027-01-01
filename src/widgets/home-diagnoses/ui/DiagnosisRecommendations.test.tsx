import {fireEvent, render, screen} from '@testing-library/react'
import {expect, test} from 'vitest'

import {parseDiagnosisHistory} from '@/entities/diagnosis/api/diagnosis-repository'

import {DiagnosisBlocks} from './DiagnosisBlocks'

test('в диагноз попадает только сохранённая рекомендация своей неисправности', async () => {
    const result = parseDiagnosisHistory(
        [
            {
                uid: 1,
                date: '2026-12-21T00:00:00Z',
                technical: {
                    resultPayload: {
                        states: [],
                        legacyStates: [
                            {
                                diagnosisStateId: 8,
                                diagnosisArchiveOrder: 1,
                                diagnosisStateName: 'Дисбаланс',
                                strengthState: 'Medium',
                                associations: [],
                            },
                        ],
                    },
                    protocolMetadata: {
                        repairRecommendations: [
                            {
                                diagnosisStateId: 8,
                                diagnosisArchiveOrder: 1,
                                code: '1.2',
                                name: 'Осмотреть крепления',
                            },
                            {
                                diagnosisStateId: 8,
                                diagnosisArchiveOrder: 1,
                                code: '1.2',
                                name: 'Проверить зазор',
                            },
                            {
                                diagnosisStateId: 8,
                                diagnosisArchiveOrder: 2,
                                code: '1.2',
                                name: 'Чужая рекомендация',
                            },
                        ],
                    },
                },
            },
        ],
        1,
    )
    expect(result?.blocks[0]?.defects[0]?.repairRecommendations).toHaveLength(2)
    render(<DiagnosisBlocks blocks={result!.blocks} />)
    fireEvent.click(screen.getByText('Блок не указан'))
    fireEvent.click(screen.getByText('Дисбаланс'))
    expect(await screen.findByText(/Осмотреть крепления/)).toBeVisible()
    expect(screen.getByText(/Проверить зазор/)).toBeVisible()
    expect(screen.queryByText(/Чужая рекомендация/)).toBeNull()
})
