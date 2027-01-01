import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {
    groupLevelSchema,
    groupPlacementSchema,
    groupTargetsSchema,
    groupUpdateResponseSchema,
    type GroupMember,
    type GroupTargetRequest,
    type GroupTargets,
    type GroupUpdateInput,
    type GroupUpdateResponse,
} from '../model/group-etalon-update'
import {parseEtalonUpdateOperation} from './etalon-update'
import {readEtalonUpdateOutcome, type EtalonUpdatePlan} from './etalon-update-plan'

const identity = z.object({id: z.number(), name: z.string(), unitid: z.string()})
const forMember = <T extends {unitId: number}>(entries: T[], id: number) =>
    entries.filter(({unitId}) => unitId === id)

/** Приводит отчет группы к тому же представлению стадий, что и одиночный обмен. */
export function groupMemberReport(response: GroupUpdateResponse, id: number) {
    const changedUnitIds = response.changedUnitIds.filter((uid) => uid === id)
    const performed = forMember(response.performed, id)
    return {
        ...response,
        scope: 'one' as const,
        memberCount: 1 as const,
        selectedUnitIds: [id] as [number],
        preliminary: forMember(response.preliminary, id),
        performed,
        changedUnitIds,
        changedCount: performed.reduce((sum, stage) => sum + stage.changedCount, 0),
        databaseWritePerformed: changedUnitIds.length > 0,
    }
}

const placementList = z.object({
    levels: z.array(groupLevelSchema),
    placements: z.array(groupPlacementSchema),
})

/** Читает уровни и места размещения для выбора области обновления. */
export function readGroupPlacements() {
    return diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.readIntegratedEtalonPlacementsR15I},
        (value) => {
            const {levels, placements} = placementList.parse(value)
            return {
                levels: levels.filter((level) => level.deleted_at == null),
                placements: placements.filter((place) => place.deleted_at == null),
            }
        },
    )
}

/** Читает фактических участников из того же отбора, который выполняет запись. */
export function readGroupTargets(request: GroupTargetRequest) {
    return diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.readIntegratedEtalonTargetsR15I, data: request},
        (value) => {
            const result = groupTargetsSchema.parse(value)
            const {roomLevelId, enterpriseLevelId} = request.placementLevelBinding
            if (
                result.etalonId !== request.etalonId ||
                result.revision !== request.expectedRevision ||
                result.scope !== request.scope ||
                result.scopePlacementId !== (request.scopePlacementId ?? null) ||
                result.placementLevelBinding.roomLevelId !== roomLevelId ||
                result.placementLevelBinding.enterpriseLevelId !== enterpriseLevelId ||
                result.members.some(
                    (member, index) =>
                        member.unitId <= (result.members[index - 1]?.unitId ?? 0) ||
                        (request.scope === 'room' && member.room.id !== request.scopePlacementId) ||
                        (request.scope === 'enterprise' &&
                            member.enterprise.id !== request.scopePlacementId),
                )
            )
                throw Error('Ответ сервера не соответствует выбранной области.')
            return result
        },
    )
}

/** Проверяет состав, последовательность стадий и результат единичной групповой записи. */
export function requestGroupPlan(
    request: GroupUpdateInput,
    targets: GroupTargets,
    expectedPreviewSha256?: string,
) {
    const apply = expectedPreviewSha256 !== undefined
    const ids = targets.members.map(({unitId}) => unitId)
    return diezApi.request(
        {
            iface: apiIfaces.unit,
            method: apply
                ? apiMethods.applyIntegratedEtalonUpdateR15I
                : apiMethods.previewIntegratedEtalonUpdateR15I,
            data: apply ? {...request, expectedPreviewSha256} : request,
        },
        (value) => {
            const response = groupUpdateResponseSchema.parse(value)
            const changedIds = ids.filter((id) =>
                response.performed.some((stage) => stage.unitId === id && stage.changedCount > 0),
            )
            const order = ids.flatMap((id) => response.stages.map((stage) => `${id}:${stage}`))
            const stageKeys = (stages: GroupUpdateResponse['performed']) =>
                stages.map(({unitId, stage}) => `${unitId}:${stage}`).join()
            if (
                response.scope !== request.scope ||
                response.selectionSha256 !== request.expectedSelectionSha256 ||
                response.memberCount !== ids.length ||
                response.selectedUnitIds.join() !== ids.join() ||
                response.changedUnitIds.join() !== changedIds.join() ||
                response.changedCount !==
                    response.performed.reduce((sum, stage) => sum + stage.changedCount, 0) ||
                response.databaseWritePerformed !== changedIds.length > 0 ||
                stageKeys(response.preliminary) !== order.join() ||
                stageKeys(response.performed) !== (apply ? order.join() : '')
            )
                throw Error('Групповой план не совпадает с подтвержденным составом.')
            for (const id of ids)
                parseEtalonUpdateOperation(
                    groupMemberReport(response, id),
                    {...request, scope: 'one', targetUnitId: id},
                    expectedPreviewSha256,
                )
            return response
        },
    )
}

/** Перечитывает карточку и профильные категории по зафиксированному получателю. */
export async function readGroupMemberOutcome(
    member: GroupMember,
    plan: EtalonUpdatePlan,
    receipt?: GroupUpdateResponse,
) {
    const memberReceipt = receipt && groupMemberReport(receipt, member.unitId)
    const [card, readback] = await Promise.all([
        diezApi.request(
            {iface: apiIfaces.unit, method: apiMethods.getOne, data: {id: member.unitId}},
            (value) => identity.parse(value),
        ),
        readEtalonUpdateOutcome(plan, memberReceipt),
    ])
    const identityMatches =
        card.id === member.unitId && card.unitid === member.unitid && card.name === member.name
    const stagesMatch = memberReceipt?.performed.every(
        (stage, index) => stage.changedCount === plan.preview.preliminary[index]?.wouldChangeCount,
    )
    const {configuration, pictures, routes} = readback
    const {before, picturesBefore} = plan
    const unchangedWithoutReceipt =
        !receipt &&
        identityMatches &&
        readback.check.matches &&
        plan.preview.preliminary.every((stage) => stage.wouldChangeCount === 0) &&
        configuration.configurationSha256 === before.configurationSha256 &&
        configuration.topMetaSha256 === before.topMetaSha256 &&
        configuration.dsSha256 === before.dsSha256 &&
        configuration.diagnosticStatesInitialized === before.diagnosticStatesInitialized &&
        (!picturesBefore ||
            (pictures?.pictureSha256 === picturesBefore.pictureSha256 &&
                pictures.picturesInitialized === picturesBefore.picturesInitialized)) &&
        (!plan.routes || (routes?.matches === true && !routes.changed))
    return {
        ...readback,
        currentMatchesPlan: identityMatches && readback.currentMatchesPlan,
        unchangedWithoutReceipt,
        matches: identityMatches && readback.check.matches && stagesMatch === true,
    }
}
