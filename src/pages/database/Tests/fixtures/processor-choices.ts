/** Формирует один вариант правила, отделяя номер цели правила от индекса элемента параметра. */
export function processorRule(
    sourceId: number,
    name: string,
    element = 0,
    requiredFulcrumCount = 1,
) {
    return {
        sourceId,
        name,
        alternative: false as boolean | null,
        disabled: false,
        targetClassId: 156,
        targetNumber: 0,
        parameterTargets: [element],
        requiredFulcrumCount,
        logicalFulcrumsValid: true,
    }
}

/** Возвращает список процессоров и подтверждённые наборы карточек на одной версии графа. */
export function processorGraph(
    states: ReturnType<typeof processorRule>[],
    bindings: [number, number[]][],
    semanticSha256 = 'B'.repeat(64),
) {
    return {
        contractVersion: 1,
        shaParityVerified: true,
        semanticSha256,
        totalCount: states.length,
        databaseWritePerformed: false,
        states,
        targetCategoryPaths: {156: 'Подшипник/Подшипник качения', 168: 'Вал'},
        cardRules: bindings.map(([catalogItemId, sourceIds]) => ({catalogItemId, sourceIds})),
    }
}

/** В ответе сервера выбранный ID заменяется подтверждёнными полями экземпляра. */
export function resolvedProcessors(data: Record<string, unknown>) {
    const cards = JSON.parse(String(data.possible_defects)) as Record<string, unknown>[]
    return cards.map(({selectedProcessorSourceId, ...card}) =>
        selectedProcessorSourceId === undefined
            ? card
            : {
                  ...card,
                  nativeWorkingDsId: card.id,
                  processorSourceId: selectedProcessorSourceId,
                  processorSourceSha256: data.expectedGraphSha256,
              },
    )
}
