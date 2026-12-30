import {QueryClient} from '@tanstack/react-query'
import {expect, test, vi} from 'vitest'

import {diezApi} from '../diez/diez-api'
import {queryClient} from '../query-client'
import {queryKeys} from '../query-keys'
import {getUnitList} from '../unit-list'

test('общий ключ объединяет одновременные запросы и сохраняет свежесть минуту', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_request, parse) => parse([{id: 7}]))
    expect(queryClient.getDefaultOptions().queries?.staleTime).toBe(60_000)
    const client = new QueryClient({defaultOptions: queryClient.getDefaultOptions()})
    const options = {queryKey: queryKeys.equipment.units, queryFn: getUnitList}
    await Promise.all([
        client.fetchQuery(options),
        client.fetchQuery(options),
        client.fetchQuery(options),
    ])
    await client.fetchQuery(options)
    expect(request).toHaveBeenCalledTimes(1)
    // При одинаковых позициях вставка и дерево используют порядок числовых ключей.
    expect(request.mock.calls[0]?.[0]).toMatchObject({sort: 'id'})
    client.clear()
    request.mockRestore()
})
