import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'
import {diezApi} from '@/shared/api'

import {diagnosisRepository} from './api/diagnosis-repository'
import {checkDiagnosisPlacement} from './check-placement'

afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

async function check(images: {functional: string; cinematic: string}) {
    const unit = {
        id: 5,
        name: 'Насос',
        deleted_at: null,
        blocks: [],
        shafts: [],
        fulcrums: [{id: 'f', number: 1, placement: {functional: '(10, 10)(20, 20)'}}],
        transmissions: [],
    }
    const defect = {
        name: 'Износ',
        probability: 80,
        strength: 2,
        parameters: [],
        probabilityLevel: 2 as const,
        strengthLevel: 1 as const,
    }
    vi.spyOn(diagnosisRepository, 'getLatest').mockResolvedValue({
        date: '2026-12-01',
        partial: false,
        blocks: [{name: 'Блок', defects: [defect]}],
    })
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue(images)
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse([unit]))
    const messages = []
    for await (const message of checkDiagnosisPlacement(5)) messages.push(message)
    expect(request.mock.calls[0]?.[0].where).toBe('id = 5')
    return messages
}

test('обнаруживает отсутствие цели даже без схем', async () => {
    expect(await check({functional: '', cinematic: ''})).toMatchObject([
        {code: 'DIAGNOSIS_MARKER_POSITION'},
    ])
})

test('после ошибки чтения функциональной схемы проверяет кинематическую', async () => {
    vi.stubGlobal(
        'Image',
        class {
            async decode() {
                throw Error('Повреждена схема')
            }
        },
    )
    const messages = await check({functional: 'bad', cinematic: 'other'})
    expect(messages).toContainEqual(
        expect.objectContaining({path: 'cinematic', code: 'DIAGNOSIS_MARKER_POSITION'}),
    )
    expect(messages).toContainEqual(
        expect.objectContaining({path: 'functional', code: 'DIAGNOSIS_MARKER_UNCHECKED'}),
    )
})
