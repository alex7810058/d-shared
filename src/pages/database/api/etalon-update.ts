import {etalonApi} from '@/entities/etalon'
import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {
    r13EtalonSchema,
    r15fReadSchema,
    r15fgReadSchema,
    r15iResponseSchema,
    type EtalonUpdateInput,
    type EtalonUpdateResponse,
} from '../model/etalon-update'
import {etalonBlockPlanMatches} from './etalon-update-blocks'

/** Сверяет серверный отчет по одному агрегату с выбранными стадиями и решениями. */
export function parseEtalonUpdateOperation(
    value: unknown,
    input: EtalonUpdateInput,
    hash?: string,
): EtalonUpdateResponse {
    const result = r15iResponseSchema.parse(value)
    const apply = hash !== undefined
    const reverse = input.direction === 'unit-to-etalon'
    const unitId = reverse ? input.sourceUnitId : input.targetUnitId
    const stages = [
        ...(input.mask & 8 ? ['Route'] : []),
        ...(input.mask & 6 ? ['CfgDs'] : []),
        ...(input.mask & 1 ? ['Picture'] : []),
    ]
    if (
        result.operation !== (apply ? 'apply' : 'preview') ||
        result.direction !== input.direction ||
        result.readOnly === apply ||
        result.atomicTransaction !== apply ||
        result.etalonId !== input.etalonId ||
        result.revision !== input.expectedRevision ||
        result.finalRevision !== result.revision + (reverse ? result.changedCount : 0) ||
        result.mask !== input.mask ||
        result.selectedUnitIds[0] !== unitId ||
        result.stages.join() !== stages.join() ||
        result.preliminary.map((stage) => stage.stage).join() !== stages.join() ||
        !etalonBlockPlanMatches(input, result, unitId) ||
        result.preliminary.some(
            (stage) =>
                stage.unitId !== unitId ||
                stage.changedCount !== 0 ||
                (stage.stage !== 'Route' &&
                    (stage.memberReports[0].unitId !== unitId ||
                        stage.wouldChangeCount !== Number(stage.memberReports[0].changed))),
        ) ||
        result.performed.map((stage) => stage.stage).join() !== (apply ? stages.join() : '') ||
        result.performed.some((stage, index, performed) => {
            if (
                stage.unitId !== unitId ||
                stage.changedCount > (stage.stage === 'Route' && !reverse ? 3 : 1)
            )
                return true
            if (stage.stage === 'Route' && !stage.createdRoutes) return true
            if (!reverse) return false
            const start = index === 0 ? result.revision : performed[index - 1]?.afterRevision
            return (
                start === undefined ||
                stage.beforeRevision !== start ||
                stage.afterRevision !== start + stage.changedCount
            )
        }) ||
        result.changedCount !==
            result.performed.reduce((count, stage) => count + stage.changedCount, 0) ||
        result.databaseWritePerformed !== result.changedCount > 0 ||
        result.changedUnitIds.join() !== (result.databaseWritePerformed ? String(unitId) : '') ||
        (apply && result.previewSha256.toUpperCase() !== hash.toUpperCase())
    )
        throw Error('Ответ API не соответствует выбранному обновлению.')
    if (reverse && !apply && result.preservesEtalonTemplateName !== true)
        throw Error('Сервер не подтвердил сохранение имени связи эталона. Обновление недоступно.')
    if (reverse && !apply && input.mask & 4) {
        const configuration = result.preliminary.find((stage) => stage.stage === 'CfgDs')
        if (configuration?.memberReports[0].afterMasterShaftNo === undefined)
            throw Error(
                'Сервер не вернул задающий вал эталона для предпросмотра. Обновление недоступно.',
            )
    }
    return result
}

/** Обменивается данными одного агрегата с эталоном и независимо читает результат. */
export const etalonUpdateApi = {
    list: etalonApi.list,
    async getEtalon(etalonId: number) {
        const read = (data: {etalonId: number; includeReportOptions?: boolean}) =>
            diezApi.request(
                {iface: apiIfaces.unit, method: apiMethods.getEtalon, data},
                (value) => {
                    const result = r13EtalonSchema.parse(value)
                    if (result.etalonId !== etalonId)
                        throw Error('Ответ относится к другому эталону.')
                    return result
                },
            )
        try {
            return await read({etalonId, includeReportOptions: false})
        } catch (error) {
            // До обновления сервера обмен с эталоном работает по прежнему контракту.
            const unsupported = `ETALON_UNKNOWN_FIELD: ${apiMethods.getEtalon}.includeReportOptions`
            if (error instanceof ApiResponseError && error.message.endsWith(unsupported)) {
                return read({etalonId})
            }
            throw error
        }
    },
    preview: (input: EtalonUpdateInput) =>
        diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.previewIntegratedEtalonUpdateR15I,
                data: input,
            },
            (value) => parseEtalonUpdateOperation(value, input),
        ),
    apply: (input: EtalonUpdateInput, expectedPreviewSha256: string) =>
        diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.applyIntegratedEtalonUpdateR15I,
                data: {...input, expectedPreviewSha256},
            },
            (value) => parseEtalonUpdateOperation(value, input, expectedPreviewSha256),
        ),
    readConfiguration: (id: number, kind: 'unit' | 'etalon' = 'unit') =>
        diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.readEtalonCfgDsR15F,
                data: {kind, id, integrated: true},
            },
            (value) => {
                const result = r15fReadSchema.parse(value)
                if (
                    result.kind !== kind ||
                    result.id !== id ||
                    (result.kind === 'unit' && result.identity.id !== id)
                )
                    throw Error('Контрольное чтение вернуло другую запись.')
                return result
            },
        ),
    readPictures: (id: number, kind: 'unit' | 'etalon' = 'unit') =>
        diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.readEtalonDsPictureR15FG,
                data: {kind, id, integrated: true},
            },
            (value) => {
                const result = r15fgReadSchema.parse(value)
                if (
                    result.kind !== kind ||
                    result.id !== id ||
                    (result.kind === 'unit' && result.identity.uid !== id)
                )
                    throw Error('Контрольное чтение вернуло другую запись.')
                return result
            },
        ),
}
