import {useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'

import {displayMachineId} from '@/entities/machine-properties'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {knownRouteSelections} from '../../api/etalon-update-routes'
import {useGroupEtalonUpdate} from '../../hooks/useGroupEtalonUpdate'
import {useUpdateRecipients} from '../../hooks/useUpdateRecipients'
import {useAggregateEditorActivity} from '../../model/editor-activity'
import {etalonUpdateCategories, type Etalon} from '../../model/etalon-update'
import type {RouteSelections} from '../../model/etalon-update-routes'
import {readExchangeProfile, saveExchangeProfile} from '../../utils/exchange-profile'
import {routeExchangeSelection} from '../../utils/exchange-routes'
import {AggregateEtalonRouteSlots} from './AggregateEtalonRouteSlots'
import {AggregateEtalonUpdateDialog} from './AggregateEtalonUpdateDialog'
import {UpdatePlan} from './AggregateEtalonUpdateSummary'
import {GroupEtalonMemberDecision, GroupEtalonMemberResult} from './GroupEtalonMemberDetails'
import {GroupEtalonScopeFields} from './GroupEtalonScopeFields'

const emptyPicks: RouteSelections = ['', '', '']

/** Показывает состав, решения и результат прямого обновления из выбранного эталона R13. */
export function GroupEtalonUpdateDialog({
    etalon,
    close,
}: {
    etalon: Pick<Etalon, 'etalonId' | 'revision' | 'name'>
    close: () => void
}) {
    const client = useQueryClient()
    const activity = useAggregateEditorActivity()
    const userId = useSessionStore((state) => state.user?.id)
    const [target, setTarget] = useState<ReturnType<typeof useUpdateRecipients>['target']>()
    const [profile] = useState(() => readExchangeProfile(userId))
    const form = useForm({defaultValues: {mask: profile.mask}})
    const mask = useWatch({control: form.control, name: 'mask'})
    const [picks, setPicks] = useState<Record<number, RouteSelections>>({})
    const update = useGroupEtalonUpdate(etalon, mask)
    const recipients = useUpdateRecipients(update.placements, () => {
        update.clearSelection()
        setPicks({})
    })
    function remember() {
        recipients.remember()
        saveExchangeProfile(userId, {mask})
    }
    const members = update.selection?.targets.members ?? []
    const disabled = Boolean(update.busy || update.outcome)
    const selectedRoutes = (unitId: number, index: number) =>
        picks[unitId] ?? knownRouteSelections(update.routeQueries[index]?.data) ?? emptyPicks
    const choices = Object.fromEntries(
        members.map(({unitId}, index) => [
            unitId,
            routeExchangeSelection(
                false,
                selectedRoutes(unitId, index),
                update.etalonRoutes.data,
                update.routeQueries[index]?.data,
            ),
        ]),
    )
    const routesReady =
        !(mask & 8) ||
        (!update.etalonRoutes.isFetching &&
            !update.etalonRoutes.isError &&
            members.every(
                ({unitId}, index) =>
                    !update.routeQueries[index]?.isFetching &&
                    !update.routeQueries[index]?.isError &&
                    choices[unitId] !== undefined,
            ))
    const pendingDecisions = Object.keys(update.decisions).length > 0
    const hasChanges = update.group?.preview.preliminary.some((stage) => stage.wouldChangeCount > 0)
    const clearsRoutes = update.group?.preview.preliminary.some(
        (stage) =>
            stage.stage === 'Route' &&
            stage.modeOperations.some(({action}) => action === 'archive'),
    )
    function changeMask(next: number) {
        form.setValue('mask', next)
        update.clearPlan()
    }
    if (target)
        return (
            <AggregateEtalonUpdateDialog
                id={target.id}
                name={target.name}
                unitid={target.unitid}
                fixed={etalon}
                close={close}
                canApply={!activity.protected}
                refreshProperties={() =>
                    client.invalidateQueries({
                        queryKey: queryKeys.database.aggregateProperties(target.id),
                    })
                }
            />
        )
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !update.busy) {
                    remember()
                    close()
                }
            }}
        >
            <DialogContent
                showCloseButton={!update.busy}
                className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
            >
                <DialogTitle className="m-0">Обновить связанные агрегаты</DialogTitle>
                <ScrollArea
                    orientation="vertical"
                    className="min-h-0"
                    viewportClassName="max-h-[calc(100svh-6rem)]"
                    contentClassName="grid gap-4 p-6"
                >
                    <DialogDescription className="wrap-anywhere">
                        Эталон «{etalon.name}»
                    </DialogDescription>
                    <GroupEtalonScopeFields
                        catalog={update.placements}
                        onUnit={(unit) => {
                            remember()
                            setTarget(unit)
                        }}
                        disabled={disabled}
                        recipients={recipients}
                        onLoad={(scope) => {
                            setPicks({})
                            void update.load({
                                ...scope,
                                etalonId: etalon.etalonId,
                                expectedRevision: etalon.revision,
                            })
                        }}
                    />
                    {update.busy && <output>{update.busy}</output>}
                    {update.selection && members.length === 0 && (
                        <p>Нет связанных агрегатов в выбранной области.</p>
                    )}
                    {members.length > 0 && (
                        <>
                            <fieldset className="grid gap-2" disabled={disabled}>
                                <legend className="mb-2 font-medium">Что обновить</legend>
                                <Button
                                    className="justify-self-start"
                                    variant="outline"
                                    onClick={() => changeMask(15)}
                                >
                                    Все
                                </Button>
                                {etalonUpdateCategories.map(({bit, label}) => (
                                    <label key={bit} className="flex items-center gap-2">
                                        <Checkbox
                                            checked={Boolean(mask & bit)}
                                            onCheckedChange={(checked) =>
                                                changeMask(
                                                    checked === true ? mask | bit : mask & ~bit,
                                                )
                                            }
                                        />
                                        {label}
                                    </label>
                                ))}
                            </fieldset>
                            <section className="grid gap-2">
                                <h3 className="font-medium">
                                    Получатели с сервера ({members.length})
                                </h3>
                                <ul aria-label="Получатели с сервера" className="grid gap-3">
                                    {members.map((member, index) => {
                                        const {
                                            unitId,
                                            name,
                                            unitid,
                                            enterprise: plant,
                                            room: house,
                                        } = member
                                        const routeQuery = update.routeQueries[index]
                                        const plan = update.group?.plans.find(
                                            (entry) => entry.unitId === unitId,
                                        )?.plan
                                        const decision = update.decisions[unitId]
                                        return (
                                            <li
                                                key={unitId}
                                                className="grid gap-3 rounded border p-3"
                                            >
                                                <div>
                                                    <h4 className="font-medium">
                                                        {unitid
                                                            ? `${displayMachineId(unitid)} · ${name}`
                                                            : name || `Агрегат №${unitId}`}
                                                    </h4>
                                                    <p className="text-sm">
                                                        {plant.name} / {house.name}
                                                    </p>
                                                </div>
                                                {!!(mask & 8) && !update.outcome && (
                                                    <AggregateEtalonRouteSlots
                                                        reverse={false}
                                                        picks={selectedRoutes(unitId, index)}
                                                        etalon={update.etalonRoutes.data}
                                                        working={routeQuery?.data}
                                                        busy={Boolean(
                                                            update.etalonRoutes.isFetching ||
                                                            routeQuery?.isFetching,
                                                        )}
                                                        disabled={disabled}
                                                        error={
                                                            update.etalonRoutes.isError ||
                                                            routeQuery?.isError
                                                                ? 'Не удалось прочитать маршруты.'
                                                                : undefined
                                                        }
                                                        onChange={(next) => {
                                                            setPicks((previous) => ({
                                                                ...previous,
                                                                [unitId]: next,
                                                            }))
                                                            update.clearPlan(unitId)
                                                        }}
                                                    />
                                                )}
                                                {decision && (
                                                    <GroupEtalonMemberDecision
                                                        disabled={disabled}
                                                        decision={decision}
                                                        chooseBlocks={(choice) =>
                                                            update.chooseBlocks(unitId, choice)
                                                        }
                                                        chooseNested={(choice) =>
                                                            update.chooseNested(unitId, choice)
                                                        }
                                                    />
                                                )}
                                                {plan &&
                                                    (update.outcome ? (
                                                        <GroupEtalonMemberResult
                                                            plan={plan}
                                                            result={update.outcome.results[unitId]}
                                                            receipt={Boolean(
                                                                update.outcome.receipt,
                                                            )}
                                                        />
                                                    ) : (
                                                        <UpdatePlan plan={plan} />
                                                    ))}
                                            </li>
                                        )
                                    })}
                                </ul>
                            </section>
                            {!update.outcome && (
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        variant="outline"
                                        disabled={
                                            disabled || !mask || !routesReady || pendingDecisions
                                        }
                                        onClick={() => void update.prepare(choices)}
                                    >
                                        Построить предпросмотр
                                    </Button>
                                    {hasChanges && (
                                        <Button
                                            disabled={disabled || activity.protected}
                                            onClick={() => void update.confirm()}
                                        >
                                            {clearsRoutes
                                                ? 'Обновить группу и очистить позиции'
                                                : 'Подтвердить и обновить группу'}
                                        </Button>
                                    )}
                                </div>
                            )}
                            {update.outcome &&
                                Object.values(update.outcome.results).some(
                                    (entry) => !entry?.matches,
                                ) && (
                                    <Button
                                        variant="outline"
                                        disabled={Boolean(update.busy)}
                                        className="justify-self-start"
                                        onClick={() => void update.reread()}
                                    >
                                        Повторить контрольное чтение
                                    </Button>
                                )}
                        </>
                    )}
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}
