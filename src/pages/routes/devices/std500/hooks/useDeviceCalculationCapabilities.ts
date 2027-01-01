import {useQuery} from '@tanstack/react-query'
import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'
import {calculationStandardMethods} from '@/shared/api/api-methods'

import type {CalculationStandardFamily} from '../model/calculation-standard-family'

/** Проверяет наличие серверных команд для расчётного стандарта прибора. */
export function useDeviceCalculationCapabilities(family: CalculationStandardFamily | undefined) {
    const methods = family && calculationStandardMethods[family]
    return useQuery({
        queryKey: queryKeys.routesEditor.calculationCapabilities(family),
        queryFn: () =>
            diezApi.request(
                {iface: apiIfaces.diaes, method: apiMethods.getCapabilities, data: {}},
                (data) => {
                    const result = z
                        .object({
                            methods: z.record(z.string(), z.unknown()),
                            calculationStandardDirections: z.boolean().optional(),
                            calculationStandardGroupPaste: z.boolean().optional(),
                        })
                        .safeParse(data)
                    const supported = result.data?.methods
                    const fulcrums =
                        supported?.[apiMethods.previewCalculationStandardFulcrum] === true &&
                        supported?.[apiMethods.saveCalculationStandardFulcrums] === true
                    return {
                        create: !!methods && supported?.[methods.create] === true,
                        edit:
                            !!methods &&
                            supported?.['preview' in methods ? methods.preview : methods.edit] ===
                                true &&
                            supported[methods.save] === true,
                        deleteGroup:
                            !!methods &&
                            'deleteGroup' in methods &&
                            supported?.[methods.deleteGroup] === true,
                        replace: supported?.[apiMethods.replaceStandardCalculationRoute] === true,
                        fulcrums,
                        directions: fulcrums && result.data?.calculationStandardDirections === true,
                        groupPaste: fulcrums && result.data?.calculationStandardGroupPaste === true,
                        load:
                            fulcrums &&
                            supported?.[apiMethods.previewCalculationRouteLoad] === true,
                        manualFunction:
                            supported?.[apiMethods.previewCalculationStandardFunction] === true &&
                            supported[apiMethods.saveCalculationStandardFunction] === true,
                    }
                },
            ),
        enabled: family !== undefined,
        retry: false,
    })
}
