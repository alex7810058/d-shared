import type {Etalon} from '../model/etalon-update'
import type {ExchangeRouteSelection} from '../model/etalon-update-routes'
import type {
    GroupTargetRequest,
    GroupTargets,
    GroupUpdateInput,
    GroupUpdateResponse,
} from '../model/group-etalon-update'
import {etalonUpdateError} from '../utils/etalon-update-plan'
import {
    prepareEtalonUpdate,
    type EtalonUpdatePlan,
    type EtalonUpdatePreparation,
} from './etalon-update-plan'
import {groupMemberReport, requestGroupPlan} from './group-etalon-update'

type Difference = Extract<EtalonUpdatePreparation, {kind: 'difference'}>
type BlockMismatch = Extract<EtalonUpdatePreparation, {kind: 'block-mismatch'}>
export type GroupMemberChoice = {
    draft?: Difference['draft']
    blocks?: NonNullable<BlockMismatch['selection']['blockChoice']>
}
type MemberPlan = {unitId: number; plan: EtalonUpdatePlan}
export type GroupPlan = {
    input: GroupUpdateInput
    targets: GroupTargets
    preview: GroupUpdateResponse
    plans: MemberPlan[]
}
export type GroupMemberDecision = Difference | BlockMismatch
export type GroupSelection = {request: GroupTargetRequest; targets: GroupTargets}

/** Собирает решения по каждому агрегату и сверяет их с единым серверным планом. */
export async function prepareGroupEtalonUpdate(
    etalon: Pick<Etalon, 'etalonId' | 'revision'>,
    selection: GroupSelection,
    mask: number,
    routes: Record<number, ExchangeRouteSelection | undefined>,
    choices: Record<number, GroupMemberChoice>,
): Promise<
    | {kind: 'decisions'; decisions: Record<number, GroupMemberDecision>}
    | {kind: 'plan'; plan: GroupPlan}
> {
    const next: Record<number, Difference | BlockMismatch> = {}
    const plans: MemberPlan[] = []
    for (const member of selection.targets.members) {
        const {unitId} = member
        const choice = choices[unitId]
        const result = await prepareEtalonUpdate(
            unitId,
            {
                etalonId: etalon.etalonId,
                expectedRevision: etalon.revision,
                expectedTemplateName: selection.targets.templateName,
                mask,
                direction: 'etalon-to-unit',
                routes: routes[unitId],
                blockChoice: choice?.blocks,
            },
            choice?.draft,
        ).catch((error) => {
            throw Error(
                `${member.unitid || member.name}: ${etalonUpdateError(error, 'etalon-to-unit')}`,
            )
        })
        if (result.kind === 'plan') plans.push({unitId, plan: result.plan})
        else next[unitId] = result
    }
    if (Object.keys(next).length) return {kind: 'decisions', decisions: next}
    const optionsByUnit = Object.assign(
        {},
        ...plans.map(({plan}) => plan.input.optionsByUnit ?? {}),
    ) as GroupUpdateInput['optionsByUnit']
    const input: GroupUpdateInput = {
        ...selection.request,
        direction: 'etalon-to-unit',
        mask,
        expectedSelectionSha256: selection.targets.selectionSha256,
        optionsByUnit,
    }
    const preview = await requestGroupPlan(input, selection.targets)
    const memberPlans = plans.map(({unitId, plan}) => {
        const report = groupMemberReport(preview, unitId)
        if (
            report.preliminary.some(
                (stage, index) =>
                    stage.previewSha256 !== plan.preview.preliminary[index]?.previewSha256,
            )
        )
            throw Error('Данные получателя изменились. Постройте предпросмотр заново.')
        return {unitId, plan: {...plan, preview: report}}
    })
    return {kind: 'plan', plan: {input, targets: selection.targets, preview, plans: memberPlans}}
}
