import {renderToStaticMarkup} from 'react-dom/server'
import {describe, expect, it} from 'vitest'

import {parseDiagnosisHistory} from '@/entities/diagnosis'
import {defectData} from '@/entities/diagnosis/utils/defect-data'

import {filterDiagnosisBlocks} from '../utils/utils'
import {DefectIndicators} from './DefectIndicators'
import {DiagnosisParameterTable} from './DiagnosisParameterTable'

describe('Уровни дефекта в сохранённом диагнозе', () => {
    it.each([
        [60, 'None', 0, 0, 'text-green-600', 'bg-green-600', 1],
        [70, 'Medium', 1, 2, 'text-probability-warning-icon', 'bg-amber-500', 2],
        [90, 'High', 2, 3, 'text-probability-warning-icon', 'bg-red-600', 3],
        [90.01, 'Low', 3, 1, 'text-critical-icon', 'bg-amber-500', 1],
        [null, null, null, null, 'text-gray-400', 'bg-gray-300', 3],
    ] as const)(
        'вероятность %s, сила %s',
        (probability, strengthState, level, strength, color, section, count) => {
            const resultPayload = {
                legacyDiagnosisAggregate: {
                    thresholds: {probabilityNone: 0.6, probabilityLow: 0.7, probabilityHigh: 0.9},
                },
                legacyStates: [
                    {
                        diagnosisStateId: 1,
                        diagnosisStateName: 'Дефект',
                        probability,
                        strengthState,
                        associations: [],
                    },
                ],
                legacyDiagnosisArchiveStates: [
                    {diagnosisStateId: 1, diagnosisStateBlockName: 'Привод'},
                ],
            }
            const result = parseDiagnosisHistory(
                [{uid: 1, date: '2026-12-10T23:59:59Z', technical: {resultPayload}}],
                1,
            )
            const defect = result!.blocks[0]!.defects[0]!
            expect(defect).toMatchObject({probabilityLevel: level, strengthLevel: strength})
            const html = renderToStaticMarkup(<DefectIndicators defect={defect} />)
            expect(html).toContain(color)
            expect(html.split(section)).toHaveLength(count + 1)
            expect(html).toContain(strength === null ? 'Нет данных' : `Уровень ${strength} из 3`)
        },
    )
})

describe('Отметка нерассчитанных параметров', () => {
    it.each([
        ['or', true, true],
        ['and', true, false],
        ['and', false, true],
        ['xor', true, true],
    ] as const)('учитывает правило %s и активность параметра %s', (relation, isEnabled, enough) => {
        const active = {isEnabled: true, parameterRuntimeEnabled: true, parameterUseCount: 1}
        const data = defectData(
            {
                associations: [
                    {
                        relation,
                        locators: [
                            {...active, isDefined: true},
                            {...active, isEnabled, isDefined: false},
                        ],
                    },
                ],
            },
            [],
        )
        expect(data.hasEnoughData).toBe(enough)
        const html = renderToStaticMarkup(
            <DefectIndicators
                defect={{
                    ...data,
                    name: 'Дефект',
                    probability: 80,
                    probabilityLevel: 2,
                    strength: 2,
                    strengthLevel: 2,
                    parameters: [],
                }}
            />,
        )
        expect(html).toContain('Вероятность: средний уровень')
        expect(html).toContain('Сила дефекта')
        expect(html.includes('<sup')).toBe(!enough)
        expect(html.includes('недостаточно данных для оценки дефекта')).toBe(!enough)
    })

    it('отмечает недостаточность даже без расшифровки и не выдаёт её за норму', () => {
        const defect = {
            name: 'Опора',
            hasEnoughData: false,
            probabilityLevel: 0,
            strengthLevel: 0,
            probability: 0,
            strength: 0,
            parameters: [],
        } as const
        const html = renderToStaticMarkup(<DefectIndicators defect={{...defect, parameters: []}} />)
        expect(html).toContain('Недостаточно данных для оценки дефекта')
        expect(html).not.toContain('text-green-600')
    })
    it('оставляет в выявленных только значимые уровни вероятности и силы', () => {
        const defect = {
            name: 'Дефект',
            status: 'warning' as const,
            strength: 2,
            probability: 10,
            parameters: [],
        }
        const blocks = [
            {
                name: 'Блок',
                defects: [
                    {...defect, probabilityLevel: 0 as const},
                    {...defect, name: 'Значимый', probabilityLevel: 1 as const},
                ],
            },
        ]
        expect(
            filterDiagnosisBlocks(blocks, 'identified', '', 'default')[0]?.defects.map(
                (d) => d.name,
            ),
        ).toEqual(['Значимый'])
        expect(filterDiagnosisBlocks(blocks, 'all', '', 'default')[0]?.defects).toHaveLength(2)
    })
    it('оставляет уставки и помечает только отсутствующее значение включённого параметра', () => {
        const html = renderToStaticMarkup(
            <DiagnosisParameterTable
                parameters={[
                    {name: 'Включён', enabled: true, low: 0, high: 12, value: null},
                    {name: 'Отключён', enabled: false, low: null, high: null, value: null},
                ]}
                onSelect={() => undefined}
            />,
        )
        expect(html).toMatch(/>0<\/td>.*>12<\/td>.*>\?\?\?<\/td>/)
        expect(html.match(/>\?\?\?<\/td>/g)).toHaveLength(1)
        expect(html).toContain('Показать: Значение параметра не определено')
        expect(html).toContain('Показать: Параметр отключён')
    })
})
