import {useMutation} from '@tanstack/react-query'

import {
    runDspAssembly,
    type RunDspAssemblyInput,
    type RunDspAssemblyResponse,
} from '@/pages/operations/api/dsp-execution-repository'

/** Mutation для ручного DSP-расчёта (runDspAssembly resultMode:"inline"). */
export function useRunDspAssembly() {
    return useMutation<RunDspAssemblyResponse, Error, RunDspAssemblyInput>({
        mutationFn: (input) => runDspAssembly(input),
    })
}
