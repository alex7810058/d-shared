import type {useAggregateEtalonUpdate} from '../../hooks/useAggregateEtalonUpdate'
import {etalonUpdateCategories} from '../../model/etalon-update'
import {etalonRoutePositions} from '../../model/etalon-update-routes'

type Update = ReturnType<typeof useAggregateEtalonUpdate>
const absent = 'данные отсутствуют'
const readCount = (before: number | null, after: number | null) =>
    before === after ? String(after ?? absent) : `${before ?? absent} → ${after ?? absent}`
const readChange = (before: string, after: string) =>
    before === after ? 'без изменений' : 'изменены'

/** Показывает категории, решения оператора и эффекты серверного плана. */
export function UpdatePlan({plan}: {plan: NonNullable<Update['plan']>}) {
    const cfg = plan.preview.preliminary.find((stage) => stage.stage === 'CfgDs')?.memberReports[0]
    const pic = plan.preview.preliminary.find((stage) => stage.stage === 'Picture')
        ?.memberReports[0]
    const route = plan.preview.preliminary.find((stage) => stage.stage === 'Route')
    const omitted = plan.preview.preliminary.flatMap((stage) =>
        stage.stage === 'Route' ? [] : stage.omittedReferences,
    )
    const unverified = plan.preview.preliminary.flatMap((stage) =>
        stage.stage === 'Route' ? [] : (stage.unverifiedProcessorBindings ?? []),
    )
    const effects = [
        pic?.changedPicture,
        cfg?.changedDs,
        cfg?.changedCfg || cfg?.changedMeta,
        route?.wouldChangeCount,
    ]
    const reverse = plan.input.direction === 'unit-to-etalon'
    const hasChanges = plan.preview.preliminary.some((stage) => stage.wouldChangeCount)
    return (
        <section className="grid gap-2" aria-label="План обновления">
            <h3 className="font-medium">План обновления</h3>
            <p>
                {reverse ? 'Получатель: эталон' : 'Эталон'} «{plan.etalonName}»
            </p>
            {(cfg || pic) && <p>Пар блоков по порядку: {(cfg ?? pic)?.matchedBlocks}</p>}
            {plan.blockChoice?.decision === 'IDCANCEL' && (
                <p>
                    Обновление блоков остановлено. В план входят только изменения, выполняемые до
                    обновления блоков.
                </p>
            )}
            <ul className="list-inside list-disc">
                {etalonUpdateCategories.map(
                    ({bit, label}, index) =>
                        (plan.input.mask & bit || effects[index]) && (
                            <li key={bit}>
                                {label} — {effects[index] ? 'есть изменения' : 'без изменений'}
                            </li>
                        ),
                )}
            </ul>
            {route && plan.routes && (
                <ul aria-label="План переноса маршрутов" className="grid gap-1">
                    {route.skipReason && (
                        <li>У рабочего агрегата пустой или временный код. Маршруты пропущены.</li>
                    )}
                    {etalonRoutePositions.map(({slot, label}) => {
                        const op = route.modeOperations.find((entry) => entry.slot === slot)
                        if (!op) return <li key={slot}>{label} · пропущено</li>
                        const etalon = plan.routes?.etalon.modes.find((mode) => mode.slot === slot)
                        const working = plan.routes?.working.routes.find(
                            (item) => item.id === (reverse ? op.sourceRouteId : op.targetRouteId),
                        )
                        const etalonText =
                            etalon?.routeId != null ? `№${etalon.routeId} ${etalon.name}` : 'пусто'
                        const workingText = working ? `№${working.id} ${working.name}` : 'пусто'
                        const effect =
                            op.action === 'archive'
                                ? 'Очистить позицию и архивировать рабочий маршрут.'
                                : op.action === 'replace-archive-prior'
                                  ? working
                                      ? 'Архивировать рабочий маршрут и создать копию.'
                                      : 'Создать рабочую копию.'
                                  : op.action === 'capture'
                                    ? 'Записать маршрут в эталон.'
                                    : op.action === 'empty' && etalon?.routeId != null
                                      ? 'Очистить позицию эталона.'
                                      : 'Без изменений.'
                        return (
                            <li key={slot}>
                                <p className="font-medium">{label}</p>
                                <p>
                                    {reverse
                                        ? `В агрегате: ${workingText}. В эталоне до записи: ${etalonText}.`
                                        : `В эталоне: ${etalonText}. В агрегате до записи: ${workingText}.`}
                                </p>
                                <p>{effect}</p>
                                {!reverse &&
                                    op.action === 'replace-archive-prior' &&
                                    etalon?.header === null && (
                                        <p>
                                            В архиве нет сведений о настройках заголовка. Копия
                                            будет без этих настроек.
                                        </p>
                                    )}
                            </li>
                        )
                    })}
                    {!route.skipReason && <li>Новые копии создаются без привязок к приборам.</li>}
                    {reverse && plan.routes.etalon.unassignedRoutesCount > 0 && (
                        <li>
                            Маршруты эталона вне трёх позиций сохранятся (
                            {plan.routes.etalon.unassignedRoutesCount}).
                        </li>
                    )}
                </ul>
            )}
            {cfg?.changedDs && (
                <p>
                    Диагностических состояний:{' '}
                    {readCount(plan.before.dsCount, cfg.afterDiagnosticStates.items.length)}.
                </p>
            )}
            {Boolean(plan.input.mask & 4) && reverse && (
                <>
                    <p>
                        {plan.templateName
                            ? `Имя связи эталона сохранится: «${plan.templateName}».`
                            : 'Эталон останется без имени связи.'}
                    </p>
                    {cfg?.afterMasterShaftNo !== undefined && (
                        <p>
                            Задающий вал эталона после обновления:{' '}
                            {cfg.afterMasterShaftNo ?? 'не выбран'}.
                        </p>
                    )}
                </>
            )}
            {Boolean(plan.input.mask & 4) && !reverse && (
                <p>
                    {plan.templateName == null
                        ? 'Имя связи с эталоном отсутствует в снимке.'
                        : `Имя связи с эталоном может быть обновлено до «${plan.templateName}».`}
                    {plan.masterShaftNo === undefined
                        ? ''
                        : ` Задающий вал по эталону: ${plan.masterShaftNo ?? 'не выбран'}.`}
                </p>
            )}
            {!!cfg?.nestedFourSetClonedBlocks.length && (
                <p>Замена вложенных наборов блоков включает диагностические состояния.</p>
            )}
            {pic?.changedBounds && (
                <p>Вместе с рисунками изменится размещение элементов на схемах.</p>
            )}
            {plan.answers.map((answer) => (
                <p key={answer.key}>
                    {answer.title}. {answer.counts.join('. ')}.{' '}
                    {answer.decision === 'IDYES'
                        ? 'Заменить вложенный набор.'
                        : reverse
                          ? 'Сохранить набор эталона.'
                          : 'Сохранить рабочий набор.'}
                </p>
            ))}
            {omitted.length > 0 && (
                <p>
                    Сервер пропустит ссылки без соответствий ({omitted.length}):{' '}
                    {omitted
                        .map((entry) => (typeof entry === 'string' ? entry : entry.sourceFulcrumId))
                        .join(', ')}
                    .
                </p>
            )}
            {unverified.length > 0 && (
                <p>
                    Привязки вычислителей не подтверждены:{' '}
                    {unverified.map((entry) => entry.processorName).join(', ')}.
                </p>
            )}
            {!hasChanges && <p>Изменений нет.</p>}
        </section>
    )
}

/** Показывает состояние получателя по контрольному чтению. */
export function UpdateOutcome({outcome}: {outcome: NonNullable<Update['outcome']>}) {
    const {configuration, pictures, plan} = outcome
    const {before, picturesBefore} = plan
    const readConfig =
        Boolean(plan.input.mask & 4) ||
        plan.preview.preliminary.some(
            (stage) => stage.stage === 'Picture' && stage.memberReports[0].changedBounds,
        )
    const readDs =
        Boolean(plan.input.mask & 2) ||
        plan.preview.preliminary.some(
            (stage) => stage.stage === 'CfgDs' && stage.memberReports[0].changedDs,
        )
    return (
        <section aria-label="Результат обновления" className="grid gap-2">
            <output>{outcome.message}</output>
            {outcome.routes?.positions.length === 0 && outcome.routes.matches && (
                <p>Контрольное чтение подтвердило, что маршруты агрегата сохранились.</p>
            )}
            {outcome.routes && outcome.routes.positions.length > 0 && (
                <ul className="grid gap-1" aria-label="Маршруты после контрольного чтения">
                    {etalonRoutePositions.map(({slot, label}) => {
                        const result = outcome.routes?.positions.find(
                            (position) => position.slot === slot,
                        )
                        return (
                            <li key={slot}>
                                {label} ·{' '}
                                {result?.id === null
                                    ? 'пусто'
                                    : result?.id === undefined
                                      ? 'результат не подтверждён'
                                      : `№${result.id} ${result.name ?? ''}`}
                            </li>
                        )
                    })}
                </ul>
            )}
            {configuration && (
                <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                    {readConfig && (
                        <>
                            <dt>Данные конфигурации</dt>
                            <dd>
                                {readChange(
                                    before.configurationSha256,
                                    configuration.configurationSha256,
                                )}
                            </dd>
                            <dt>Общие свойства</dt>
                            <dd>{readChange(before.topMetaSha256, configuration.topMetaSha256)}</dd>
                        </>
                    )}
                    {readDs && (
                        <>
                            <dt>Данные ДС</dt>
                            <dd>
                                {before.diagnosticStatesInitialized ===
                                configuration.diagnosticStatesInitialized
                                    ? readChange(before.dsSha256, configuration.dsSha256)
                                    : 'изменены'}
                            </dd>
                            <dt>Диагностических состояний</dt>
                            <dd>{readCount(before.dsCount, configuration.dsCount)}</dd>
                        </>
                    )}
                    {picturesBefore && pictures && (
                        <>
                            <dt>Рисунки</dt>
                            <dd>
                                {picturesBefore.picturesInitialized === pictures.picturesInitialized
                                    ? readChange(
                                          picturesBefore.pictureSha256,
                                          pictures.pictureSha256,
                                      )
                                    : 'изменены'}
                            </dd>
                            <dt>Схем</dt>
                            <dd>{readCount(picturesBefore.schemeCount, pictures.schemeCount)}</dd>
                        </>
                    )}
                </dl>
            )}
        </section>
    )
}
