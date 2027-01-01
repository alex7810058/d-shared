import type {GraphRequest} from '../model/calculations-graph'
import {getAcousticSeries, type GetAcousticSeriesResponse} from './acoustic-series-repository'
import {runDspAssembly, type RunDspAssemblyResponse} from './dsp-execution-repository'
import {getDspVisualization, type GetDspVisualizationResponse} from './dsp-visualization-repository'

export type GraphResponse =
    | {kind: 'series'; data: GetAcousticSeriesResponse}
    | {kind: 'dsp'; data: RunDspAssemblyResponse}
    | {kind: 'visualization'; data: GetDspVisualizationResponse}

export async function executeGraphRequest(request: GraphRequest): Promise<GraphResponse> {
    if (request.kind === 'series') {
        return {kind: request.kind, data: await getAcousticSeries(request.params)}
    }
    if (request.kind === 'dsp') {
        return {kind: request.kind, data: await runDspAssembly(request.params)}
    }
    return {kind: 'visualization', data: await getDspVisualization(request.params)}
}
