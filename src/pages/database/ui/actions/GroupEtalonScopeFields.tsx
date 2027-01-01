import {defaultHierarchy, useHierarchyNames} from '@/entities/application-settings'
import {displayMachineId} from '@/entities/machine-properties'
import {Button} from '@/shared/ui/button'

import type {useGroupEtalonUpdate} from '../../hooks/useGroupEtalonUpdate'
import type {useUpdateRecipients} from '../../hooks/useUpdateRecipients'
import type {GroupTargetRequest} from '../../model/group-etalon-update'
import {EtalonSelectField} from './EtalonSelectField'

function option({id, name}: {id: number; name: string}) {
    return {value: String(id), label: `${name} · №${id}`}
}

/** Выбирает агрегат по месту и ID либо область поиска по полю «Эталон». */
export function GroupEtalonScopeFields({
    catalog,
    disabled,
    onLoad,
    onUnit,
    recipients,
}: {
    catalog: ReturnType<typeof useGroupEtalonUpdate>['placements']
    disabled: boolean
    onLoad: (scope: Omit<GroupTargetRequest, 'etalonId' | 'expectedRevision'>) => void
    onUnit: (unit: NonNullable<ReturnType<typeof useUpdateRecipients>['target']>) => void
    recipients: ReturnType<typeof useUpdateRecipients>
}) {
    const {
        scope,
        enterpriseLevel,
        roomLevel,
        enterprise,
        room,
        unit,
        select,
        levels,
        levelsValid,
        enterprises,
        rooms,
        units,
        candidates,
        target,
        group,
    } = recipients
    const names = useHierarchyNames()
    const plant = names.plant.trim() ? names.plant : defaultHierarchy.plant
    const house =
        names.house.trim() && names.house !== defaultHierarchy.house ? names.house : 'Помещение'
    const aggregate = names.unit.trim() ? names.unit : defaultHierarchy.unit
    const scopes = [
        {value: 'one', label: aggregate === defaultHierarchy.unit ? 'Один агрегат' : aggregate},
        {value: 'room', label: house},
        {value: 'enterprise', label: plant},
        {
            value: 'all-enterprises',
            label:
                plant === defaultHierarchy.plant
                    ? 'Все предприятия'
                    : `Все записи уровня «${plant}»`,
        },
    ]
    const levelOptions = (other: string) =>
        levels.map((level) => ({...option(level), disabled: String(level.id) === other}))
    const unavailable = disabled || catalog.isError || catalog.isFetching
    const showRoom = scope === 'room' || scope === 'one'
    return (
        <fieldset className="grid gap-3" disabled={disabled}>
            <legend className="mb-2 font-medium">Уровни рабочей базы</legend>
            <p className="text-sm">
                {plant === defaultHierarchy.plant && house === 'Помещение'
                    ? 'Укажите уровни, которые в этой базе соответствуют предприятию и помещению.'
                    : `Укажите уровни рабочей базы для «${plant}» и «${house}».`}
            </p>
            {catalog.isPending && <output>Загрузка уровней и размещений…</output>}
            {catalog.isError && (
                <div className="grid justify-items-start gap-2">
                    <p role="alert">Не удалось прочитать уровни и места размещения.</p>
                    <Button variant="outline" onClick={() => void catalog.refetch()}>
                        Повторить загрузку
                    </Button>
                </div>
            )}
            <EtalonSelectField
                label={
                    plant === defaultHierarchy.plant ? 'Уровень предприятия' : `Уровень «${plant}»`
                }
                value={enterpriseLevel}
                options={levelOptions(roomLevel)}
                disabled={unavailable}
                onChange={(value) => select('enterpriseLevel', value)}
            />
            <EtalonSelectField
                label={house === 'Помещение' ? 'Уровень помещения' : `Уровень «${house}»`}
                value={roomLevel}
                options={levelOptions(enterpriseLevel)}
                disabled={unavailable}
                onChange={(value) => select('roomLevel', value)}
            />
            <EtalonSelectField
                label="Область обновления"
                value={scope}
                options={scopes}
                disabled={disabled}
                onChange={(value) => select('scope', value)}
            />
            {scope !== 'all-enterprises' && (
                <EtalonSelectField
                    label={plant}
                    value={enterprise}
                    disabled={unavailable || !levelsValid}
                    options={enterprises.map(option)}
                    onChange={(value) => select('enterprise', value)}
                />
            )}
            {showRoom && (
                <EtalonSelectField
                    label={house}
                    value={room}
                    disabled={unavailable || !levelsValid}
                    options={rooms.map(option)}
                    onChange={(value) => select('room', value)}
                />
            )}
            {levelsValid &&
                scope !== 'all-enterprises' &&
                (!enterprises.length || (showRoom && enterprise && !rooms.length)) && (
                    <p>Нет мест размещения для выбранных уровней.</p>
                )}
            {scope === 'one' && (
                <>
                    <EtalonSelectField
                        label={aggregate}
                        value={unit}
                        disabled={unavailable || !levelsValid || units.isFetching || units.isError}
                        options={candidates.map(({id, unitid, name}) => ({
                            value: String(id),
                            label: `${unitid ? displayMachineId(unitid) : '№' + id} · ${name}`,
                        }))}
                        onChange={(value) => select('unit', value)}
                    />
                    {units.isFetching && <output>Загрузка агрегатов…</output>}
                    {units.isEnabled && units.isError && (
                        <div className="grid justify-items-start gap-2">
                            <p role="alert">Не удалось получить список агрегатов.</p>
                            <Button variant="outline" onClick={() => void units.refetch()}>
                                Повторить загрузку
                            </Button>
                        </div>
                    )}
                    {units.isEnabled &&
                        units.isSuccess &&
                        !units.isFetching &&
                        !candidates.length && <p>В этом помещении нет агрегатов.</p>}
                </>
            )}
            <Button
                className="justify-self-start"
                variant="outline"
                disabled={unavailable || (!target && !group)}
                onClick={() => {
                    if (target) onUnit(target)
                    else if (group) onLoad(group)
                }}
            >
                {scope === 'one' ? 'Выбрать агрегат' : 'Показать получателей'}
            </Button>
        </fieldset>
    )
}
