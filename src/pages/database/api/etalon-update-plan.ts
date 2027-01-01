import {ApiResponseError} from '@/shared/api'

import type {
    EtalonPictureRead,
    EtalonBlockDecision,
    EtalonUpdateDirection,
    EtalonUpdateInput,
    EtalonUpdateRead,
    EtalonUpdateResponse,
} from '../model/etalon-update'
import type {ExchangeRouteSelection} from '../model/etalon-update-routes'
import {
    checkEtalonBlockCount,
    checkEtalonMaterial,
    checkEtalonReadback,
    getEtalonDifference,
    getEtalonTemplateName,
    type EtalonDifference,
} from '../utils/etalon-update-plan'
import {etalonUpdateApi} from './etalon-update'
import {getEtalonBlockCounts, getEtalonBlockStageOptions} from './etalon-update-blocks'
import {checkRouteStage, verifyExchangeRoutes} from './etalon-update-routes'

export type EtalonUpdateSelection = {
    etalonId: number
    expectedRevision?: number
    expectedTemplateName?: string
    mask: number
    direction: EtalonUpdateDirection
    routes?: ExchangeRouteSelection
    blockChoice?: BlockChoice
}
export type EtalonUpdateAnswer = EtalonDifference & {decision: 'IDYES' | 'IDNO'}
type BlockVersions = {
    revision: number
    configurationHash: string
    etalonCount: number
    unitCount: number
}
type BlockChoice = BlockVersions & {decision: EtalonBlockDecision}
type Draft = {
    revision: number
    configurationHash: string
    answers: EtalonUpdateAnswer[]
    blockChoice?: BlockChoice
}
export type EtalonUpdatePlan = {
    input: EtalonUpdateInput
    preview: EtalonUpdateResponse
    before: EtalonUpdateRead
    picturesBefore?: EtalonPictureRead
    etalonName: string
    templateName: string | null | undefined
    masterShaftNo: number | null | undefined
    answers: EtalonUpdateAnswer[]
    routes?: ExchangeRouteSelection
    blockChoice?: BlockChoice
}

/** Читает затронутые данные и проверяет, можно ли заново открыть редактор после потери ответа. */
export async function readEtalonUpdateOutcome(
    plan: EtalonUpdatePlan,
    receipt?: EtalonUpdateResponse,
) {
    const {input} = plan
    const kind = input.direction === 'unit-to-etalon' ? 'etalon' : 'unit'
    const id = input.direction === 'unit-to-etalon' ? input.etalonId : input.targetUnitId
    const routeStage = plan.preview.preliminary.find((stage) => stage.stage === 'Route')
    const [configuration, pictures, etalon, routes] = await Promise.all([
        etalonUpdateApi.readConfiguration(id, kind),
        input.mask & 1 ? etalonUpdateApi.readPictures(id, kind) : undefined,
        kind === 'etalon' ? etalonUpdateApi.getEtalon(id) : undefined,
        plan.routes && routeStage
            ? verifyExchangeRoutes(
                  plan.routes,
                  routeStage,
                  kind === 'etalon',
                  receipt?.performed.find((stage) => stage.stage === 'Route')?.createdRoutes,
              )
            : undefined,
    ])
    if (
        etalon &&
        (configuration.revision !== etalon.revision ||
            (pictures && pictures.revision !== etalon.revision) ||
            (routes?.revision !== undefined && routes.revision !== etalon.revision))
    )
        throw Error('Эталон изменился во время контрольного чтения. Повторите чтение.')
    const check = checkEtalonReadback(plan.preview, configuration, pictures)
    const templateNameMatches = !etalon || getEtalonTemplateName(etalon) === plan.templateName
    const cfg = plan.preview.preliminary.find((stage) => stage.stage === 'CfgDs')?.memberReports[0]
    const masterShaftMatches =
        !etalon ||
        !(input.mask & 4) ||
        (etalon.snapshot.properties.masterShaftNo ?? null) === cfg?.afterMasterShaftNo
    const before = plan.before
    const identityMatches =
        before.identity?.unitid === configuration.identity?.unitid &&
        before.identity?.name === configuration.identity?.name
    const pictureChanged =
        plan.picturesBefore &&
        pictures &&
        (plan.picturesBefore.pictureSha256 !== pictures.pictureSha256 ||
            plan.picturesBefore.picturesInitialized !== pictures.picturesInitialized)
    const changed =
        before.topMetaSha256 !== configuration.topMetaSha256 ||
        before.configurationSha256 !== configuration.configurationSha256 ||
        before.dsSha256 !== configuration.dsSha256 ||
        before.diagnosticStatesInitialized !== configuration.diagnosticStatesInitialized ||
        pictureChanged ||
        routes?.changed
    const matches =
        check.matches &&
        templateNameMatches &&
        masterShaftMatches &&
        identityMatches &&
        (routes?.matches ?? true) &&
        (input.mask !== 8 ||
            (before.configurationSha256 === configuration.configurationSha256 &&
                before.dsSha256 === configuration.dsSha256 &&
                before.topMetaSha256 === configuration.topMetaSha256))
    return {
        configuration,
        pictures,
        routes,
        revision: etalon?.revision,
        check: {...check, matches},
        currentMatchesPlan: Boolean(changed && matches),
    }
}

export type EtalonUpdatePreparation =
    | {kind: 'difference'; choice: EtalonDifference; draft: Draft}
    | ({kind: 'block-mismatch'; selection: EtalonUpdateSelection} & BlockVersions)
    | {kind: 'plan'; plan: EtalonUpdatePlan}

const readConfiguration = (id: number) =>
    etalonUpdateApi.readConfiguration(id).catch(() => {
        throw Error('Не удалось прочитать конфигурацию рабочего агрегата.')
    })

/** Собирает актуальный план либо возвращает запрошенное сервером вложенное решение. */
export async function prepareEtalonUpdate(
    id: number,
    selection: EtalonUpdateSelection,
    previous?: Draft,
): Promise<EtalonUpdatePreparation> {
    const etalon = await etalonUpdateApi.getEtalon(selection.etalonId).catch(() => {
        throw Error('Не удалось прочитать снимок выбранного эталона R13.')
    })
    if (selection.expectedRevision !== undefined && selection.expectedRevision !== etalon.revision)
        throw Error('Ревизия эталона изменилась. Откройте его свойства заново.')
    if (
        selection.expectedTemplateName !== undefined &&
        selection.expectedTemplateName !== getEtalonTemplateName(etalon)
    )
        throw Error('Поле «Эталон» изменилось. Перечитайте свойства и выберите эталон заново.')
    const reverse = selection.direction === 'unit-to-etalon'
    const templateName = reverse
        ? getEtalonTemplateName(etalon)
        : checkEtalonMaterial(etalon, selection.mask)
    const unit = await readConfiguration(id)
    const before = reverse
        ? await etalonUpdateApi.readConfiguration(etalon.etalonId, 'etalon').catch(() => {
              throw Error('Не удалось прочитать конфигурацию выбранного эталона.')
          })
        : unit
    if (reverse && before.revision !== etalon.revision)
        throw Error('Эталон изменился во время подготовки. Обновите предпросмотр.')
    const counts = getEtalonBlockCounts(etalon.snapshot.configuration, unit.configuration)
    const versions = {
        ...counts,
        revision: etalon.revision,
        configurationHash: unit.configurationSha256,
    }
    const mismatch = Boolean(selection.mask & 7) && counts.etalonCount !== counts.unitCount
    const blockChoice =
        mismatch &&
        selection.blockChoice?.revision === versions.revision &&
        selection.blockChoice.configurationHash === versions.configurationHash
            ? selection.blockChoice
            : undefined
    if (mismatch && reverse)
        checkEtalonBlockCount(etalon.snapshot.configuration, unit.configuration)
    if (mismatch && !blockChoice) return {kind: 'block-mismatch', selection, ...versions}
    const blockCount =
        blockChoice?.decision === 'IDCANCEL' ? 0 : Math.min(counts.etalonCount, counts.unitCount)
    const routes = selection.mask & 8 ? selection.routes : undefined
    if (selection.mask & 8 && (!routes || (!reverse && !routes.etalon.initialized)))
        throw Error('Подтвердите назначения для трёх сохранённых позиций маршрутов.')
    if (
        routes &&
        (routes.working.id !== id ||
            routes.etalon.id !== etalon.etalonId ||
            routes.etalon.revision !== etalon.revision)
    )
        throw Error('Позиции эталона изменились. Перечитайте маршруты и обновите предпросмотр.')
    const answers =
        previous?.revision === etalon.revision &&
        previous.configurationHash === unit.configurationSha256
            ? previous.answers
            : []
    const choices = Object.fromEntries(answers.map(({key, decision}) => [key, decision]))
    const input: EtalonUpdateInput = {
        etalonId: etalon.etalonId,
        mask: selection.mask,
        expectedRevision: etalon.revision,
        ...(reverse
            ? {direction: 'unit-to-etalon', sourceUnitId: id}
            : {direction: 'etalon-to-unit', targetUnitId: id}),
        scope: 'one',
        ...(answers.length || routes || blockChoice
            ? {
                  optionsByUnit: {
                      [String(id)]: {
                          ...getEtalonBlockStageOptions(
                              selection.mask,
                              blockChoice?.decision,
                              choices,
                          ),
                          ...(routes ? {route: {slots: routes.slots}} : {}),
                      },
                  },
              }
            : {}),
    }
    const assertSameConfiguration = (current: {configurationSha256: string}) => {
        if (current.configurationSha256 !== unit.configurationSha256)
            throw Error(
                'Конфигурация агрегата изменилась во время подготовки. Обновите предпросмотр.',
            )
    }
    let preview: EtalonUpdateResponse
    try {
        preview = await etalonUpdateApi.preview(input)
    } catch (error) {
        if (!(error instanceof ApiResponseError)) throw error
        const choice = getEtalonDifference(
            error.message,
            reverse ? unit.configuration : etalon.snapshot.configuration,
            reverse ? before.configuration : unit.configuration,
            selection.mask,
            selection.direction,
        )
        if (!choice) throw error
        if (Object.hasOwn(choices, choice.key))
            throw Error('Сервер не подтвердил выбранное решение. Обновите предпросмотр.')
        assertSameConfiguration(await readConfiguration(id))
        return {
            kind: 'difference',
            choice,
            draft: {
                revision: etalon.revision,
                configurationHash: unit.configurationSha256,
                answers,
                blockChoice,
            },
        }
    }
    if (
        preview.preliminary.some(
            (stage) =>
                stage.stage !== 'Route' &&
                (stage.memberReports[0].matchedBlocks !== blockCount ||
                    stage.memberReports[0].cancelled !== (blockChoice?.decision === 'IDCANCEL')),
        )
    )
        throw Error('Состав пар блоков изменился. Обновите предпросмотр.')
    const routeStage = preview.preliminary.find((stage) => stage.stage === 'Route')
    if (routes && routeStage) checkRouteStage(routes, routeStage)
    const picturesBefore =
        selection.mask & 1
            ? await etalonUpdateApi
                  .readPictures(reverse ? etalon.etalonId : id, reverse ? 'etalon' : 'unit')
                  .catch(() => {
                      throw Error(
                          `Не удалось прочитать рисунки ${reverse ? 'эталона' : 'рабочего агрегата'} для проверки обновления.`,
                      )
                  })
            : undefined
    if (reverse) {
        if (
            picturesBefore &&
            (picturesBefore.revision !== etalon.revision ||
                picturesBefore.configurationSha256 !== before.configurationSha256)
        )
            throw Error('Эталон изменился во время подготовки. Обновите предпросмотр.')
        assertSameConfiguration(await readConfiguration(id))
    } else if (picturesBefore) assertSameConfiguration(picturesBefore)
    else if (answers.length) assertSameConfiguration(await readConfiguration(id))
    return {
        kind: 'plan',
        plan: {
            input,
            preview,
            before,
            picturesBefore,
            etalonName: etalon.name,
            templateName,
            masterShaftNo: reverse ? undefined : etalon.snapshot.properties.masterShaftNo,
            answers,
            routes,
            blockChoice,
        },
    }
}
