import {displayMachineId} from '@/entities/machine-properties'

import type {FullEtalonAssignmentPlan} from '../../api/full-etalon-assignment'

/** Показывает замену структуры, строкового кода и три позиции маршрутов до записи. */
export function FullEtalonAssignmentSummary({plan}: {plan: FullEtalonAssignmentPlan}) {
    const {member} = plan
    const archived =
        member.archivedRouteIds ??
        (member.replacedMainRouteId == null ? [] : [member.replacedMainRouteId])
    return (
        <section aria-label="Предпросмотр полного присваивания" className="grid gap-3">
            <p className="font-medium">Полное присваивание</p>
            {plan.unavailableReason && <p role="alert">{plan.unavailableReason}</p>}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt>Рабочий агрегат №{plan.targetUnitId}</dt>
                <dd>
                    {displayMachineId(member.priorLegacyUnitId)} · {member.priorUnitName}
                </dd>
                <dt>После присваивания</dt>
                <dd>
                    {displayMachineId(member.candidateLegacyUnitId)} · {member.candidateUnitName}
                </dd>
                <dt>Новая конфигурация</dt>
                <dd>
                    Блоков {member.counts.blocks}, валов {member.counts.shafts}, опор{' '}
                    {member.counts.fulcrums}, диагностических состояний{' '}
                    {member.counts.diagnosticStates}
                </dd>
            </dl>
            {member.possibleDefectChanges && (
                <p>
                    Правила неисправностей заменятся правилами эталона. Сейчас{' '}
                    {member.possibleDefectChanges.previousCount}, после присваивания{' '}
                    {member.possibleDefectChanges.nextCount}.
                </p>
            )}
            {member.blockSchemeChanges && (
                <p>
                    Схемы блоков заменятся схемами эталона. Сейчас{' '}
                    {member.blockSchemeChanges.previousCount}, после присваивания{' '}
                    {member.blockSchemeChanges.nextCount}.
                </p>
            )}
            <p>Рисунки агрегата заменятся рисунками эталона.</p>
            {archived.length > 0 && (
                <p>
                    {archived.length > 1
                        ? `Маршруты №${archived.join(', №')} останутся`
                        : `Прежний ${member.replacedMainRouteId != null ? 'основной ' : ''}маршрут №${archived[0]} останется`}{' '}
                    в архиве вместе с функциями и привязками к приборам.
                </p>
            )}
            <ul className="grid gap-1">
                {member.candidate.routeSlots.map(({slot, originRouteId}) => (
                    <li key={slot}>
                        Позиция {slot} ·{' '}
                        {originRouteId === null
                            ? 'Пусто'
                            : `Новая копия маршрута №${originRouteId}`}
                        {member.unverifiedRouteHeaderSlots.includes(slot) &&
                            ' · семейство прибора и настройки редактора неизвестны'}
                    </li>
                ))}
            </ul>
            <p>
                Числовой номер агрегата сохранится. Новые маршруты создаются без привязок к прибору.
            </p>
        </section>
    )
}
