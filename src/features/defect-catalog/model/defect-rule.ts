import {z} from 'zod'

export const associationsSchema = z.array(
    z.object({
        ordinal: z.number(),
        relationCode: z.number(),
        locators: z.array(
            z.object({
                ordinal: z.number(),
                referenceParameterId: z.number(),
                referenceParameterName: z.string(),
                logicalFulcrumIndex: z.number(),
                targetNumber: z.number(),
                enabled: z.boolean(),
                negated: z.boolean(),
            }),
        ),
    }),
)

export type DefectRuleFields = {
    disabled: boolean
    repairJobIds: string[]
    associations: z.infer<typeof associationsSchema>
}

export type DefectEditSection = 'rule' | 'repairs'

export const ruleSupportMax = 40
export const ruleTargetMax = 255

const supportError = `Введите целый номер опоры от 1 до ${ruleSupportMax}.`
const targetError = `Введите целый номер элемента от 1 до ${ruleTargetMax}.`

export const initialPositionsSchema = z.object({
    support: z.int(supportError).min(1, supportError).max(ruleSupportMax, supportError),
    element: z.int(targetError).min(1, targetError).max(ruleTargetMax, targetError),
    negated: z.boolean(),
})

export type InitialPositions = z.infer<typeof initialPositionsSchema>

/** Проверяет номера, введённые в интерфейсе и хранимые в форме как индексы с нуля. */
export function validateRulePositions(
    associations: DefectRuleFields['associations'],
    saved: DefectRuleFields['associations'],
) {
    const supports = new Set<number>()
    for (const group of associations) {
        const savedGroup = saved.find(({ordinal}) => ordinal === group.ordinal)
        for (const locator of group.locators) {
            const {logicalFulcrumIndex, targetNumber} = locator
            if (
                !Number.isInteger(logicalFulcrumIndex) ||
                logicalFulcrumIndex < 0 ||
                logicalFulcrumIndex >= ruleSupportMax
            )
                return supportError
            const savedLocator = savedGroup?.locators.find(
                ({ordinal, referenceParameterId}) =>
                    ordinal === locator.ordinal &&
                    referenceParameterId === locator.referenceParameterId,
            )
            // Существующий индекс за пределами Legacy сохраняется, пока его не меняют.
            if (
                !Number.isInteger(targetNumber) ||
                targetNumber < 0 ||
                targetNumber > 2147483647 ||
                (targetNumber >= ruleTargetMax && targetNumber !== savedLocator?.targetNumber)
            )
                return targetError
            supports.add(logicalFulcrumIndex)
        }
    }
    if (supports.size && Math.max(...supports) !== supports.size - 1)
        return 'Номера опор должны идти подряд, начиная с первой.'
}

/** Нумерует группы и параметры подряд в порядке редактора перед отправкой. */
export function normalizeRuleAssociations(associations: DefectRuleFields['associations']) {
    return associations.map((group, index) => ({
        ...group,
        ordinal: index + 1,
        locators: group.locators.map((locator, index) => ({...locator, ordinal: index + 1})),
    }))
}
