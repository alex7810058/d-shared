import {z} from 'zod'

import {jsonSchema} from '@/shared/lib/validation'

// Известная часть SRC-058; другие семейства снимков сохраняются для чтения.
export const deviceSnapshotSchema = z
    .object({
        canonicalSemanticSha256: z.string(),
        deviceKey: z.string(),
        deviceType: z.string(),
        snapshotVersion: z.number(),
        sourceRouteName: z.string(),
        sourceRouteNumber: z.number(),
        sourceTransport: z.string(),
        sourceUnitKey: z.string(),
        routeData: z.array(z.number()),
        points: z.array(
            z
                .object({
                    normalizedSemanticSha256: z.string(),
                    parameterPayloadBase64: z.string().nullable(),
                    parameterPayloadSha256: z.string().nullable(),
                    pointPayloadBase64: z.string(),
                    pointPayloadSha256: z.string(),
                    sourcePointNumber: z.number(),
                })
                .catchall(jsonSchema),
        ),
    })
    .partial()
    .catchall(jsonSchema)

export const deviceExtensionSchema = z
    .object({
        kind: z.string(),
        contractVersion: z.number(),
        config: z
            .object({
                usedChannels: z.number(),
                channelSensitivity1: z.number().nullable(),
                channelSensitivity2: z.number().nullable(),
            })
            .partial()
            .catchall(jsonSchema),
        capabilities: z
            .object({
                manualDuplicateResolution: z.boolean(),
                manualRouteFunctionCreation: z.boolean(),
                manualRouteScalarModes: z.array(z.string()),
                newRouteSynthesis: z.boolean(),
                routeDataIndependentOfDeviceTransfer: z.boolean(),
            })
            .partial()
            .catchall(jsonSchema),
    })
    .partial()
    .catchall(jsonSchema)
