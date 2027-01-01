import {Button} from '@/shared/ui/button'

import type {EtalonUpdatePlan, EtalonUpdatePreparation} from '../../api/etalon-update-plan'
import type {readGroupMemberOutcome} from '../../api/group-etalon-update'
import type {EtalonBlockDecision} from '../../model/etalon-update'
import {UpdateOutcome} from './AggregateEtalonUpdateSummary'

/** Показывает выбор только для различий, выявленных у конкретного агрегата. */
export function GroupEtalonMemberDecision({
    decision,
    chooseBlocks,
    chooseNested,
    disabled,
}: {
    decision: Exclude<EtalonUpdatePreparation, {kind: 'plan'}>
    chooseBlocks: (value: EtalonBlockDecision) => void
    chooseNested: (value: 'IDYES' | 'IDNO') => void
    disabled: boolean
}) {
    if (decision.kind === 'block-mismatch')
        return (
            <section className="grid gap-2">
                <p>
                    Разное число блоков. В эталоне: {decision.etalonCount}, в агрегате:{' '}
                    {decision.unitCount}.
                </p>
                <div className="flex flex-wrap gap-2">
                    <Button
                        variant="outline"
                        disabled={disabled}
                        onClick={() => chooseBlocks('IDYES')}
                    >
                        Обновить совпадающие блоки
                    </Button>
                    <Button
                        variant="outline"
                        disabled={disabled}
                        onClick={() => chooseBlocks('IDCANCEL')}
                    >
                        Остановить обновление блоков
                    </Button>
                </div>
                <p className="text-sm">Полное присваивание доступно в свойствах этого агрегата.</p>
            </section>
        )
    return (
        <section className="grid gap-2">
            <p className="font-medium">{decision.choice.title}</p>
            {decision.choice.counts.map((count) => (
                <p key={count}>{count}</p>
            ))}
            <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={disabled} onClick={() => chooseNested('IDNO')}>
                    Сохранить рабочий набор
                </Button>
                {decision.choice.canReplace && (
                    <Button
                        variant="outline"
                        disabled={disabled}
                        onClick={() => chooseNested('IDYES')}
                    >
                        Заменить вложенный набор
                    </Button>
                )}
            </div>
        </section>
    )
}

/** Показывает результат отдельного получателя после независимых запросов чтения. */
export function GroupEtalonMemberResult({
    plan,
    result,
    receipt,
}: {
    plan: EtalonUpdatePlan
    result: Awaited<ReturnType<typeof readGroupMemberOutcome>> | undefined
    receipt: boolean
}) {
    const message = !receipt
        ? 'Исход записи неизвестен.'
        : !result
          ? 'Контрольное чтение не удалось.'
          : result.matches
            ? 'Контрольное чтение подтвердило план.'
            : 'Контрольное чтение не подтвердило план.'
    return <UpdateOutcome outcome={{plan, ...result, message}} />
}
