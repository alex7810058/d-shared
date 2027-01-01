import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {schemeImagesApi} from '../scheme-images-api'

afterEach(() => vi.restoreAllMocks())

test('загружает активные изображения агрегата и декодирует Buffer', async () => {
    const data = 'data:image/png;base64,YQ=='
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse([
            {
                uid: 12,
                kind: 'functional',
                contents: {type: 'Buffer', data: [...new TextEncoder().encode(data)]},
                deleted_at: null,
            },
            {uid: 12, kind: 'cinematic', contents: 'old', deleted_at: '2026-01-01'},
        ]),
    )
    expect(await schemeImagesApi.load(12)).toEqual({functional: data, cinematic: ''})
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        iface: 'unitPicture',
        method: 'getList',
        where: 'uid = 12',
        data: {compactImages: true},
    })
})

test('отклоняет неоднозначные активные записи и повреждённые данные', async () => {
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementation(async (_, parse) =>
        parse([{uid: 12, kind: 'functional', contents: 12}]),
    )
    await expect(schemeImagesApi.load(12)).rejects.toBeInstanceOf(Error)
    request.mockImplementation(async (_, parse) =>
        parse([
            {uid: 12, kind: 'functional', contents: 'one'},
            {uid: 12, kind: 'functional', contents: 'two'},
        ]),
    )
    await expect(schemeImagesApi.load(12)).rejects.toThrow('несколько изображений')
})

test('отображает двоичное содержимое PNG, пришедшее из bytea', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse([
            {
                uid: 12,
                kind: 'functional',
                contents: {type: 'Buffer', data: [137, 80, 78, 71, 13, 10, 26, 10]},
                deleted_at: null,
            },
        ]),
    )
    expect((await schemeImagesApi.load(12)).functional).toBe('data:image/png;base64,iVBORw0KGgo=')
})

test('отображает BMP, полученный от сервера в двоичном виде', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse([
            {
                uid: 12,
                kind: 'functional',
                contents: {type: 'Buffer', data: [66, 77, 128, 255]},
                deleted_at: null,
            },
        ]),
    )
    expect((await schemeImagesApi.load(12)).functional).toBe('data:image/bmp;base64,Qk2A/w==')
})

test('создаёт отсутствующую запись, восстанавливает удалённую и удаляет существующую', async () => {
    let rows: unknown[] = []
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse(rows)
        return parse({uid: 12, kind: 'functional', contents: 'x', deleted_at: null})
    })
    await schemeImagesApi.save(12, 'functional', 'x')
    expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
        method: 'create',
        data: {uid: 12, kind: 'functional', contents: 'x'},
    })
    rows = [{uid: 12, kind: 'functional', contents: '', deleted_at: '2026-01-01'}]
    await schemeImagesApi.save(12, 'functional', 'x')
    expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
        method: 'update',
        data: {uid: 12, kind: 'functional', contents: 'x', deleted_at: null},
    })
    await schemeImagesApi.save(12, 'functional', '')
    expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
        method: 'update',
        data: {uid: 12, kind: 'functional', contents: '', deleted_at: expect.any(String)},
    })
})

test('не изменяет неоднозначные записи одного типа', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse([
            {uid: 12, kind: 'functional', contents: 'a'},
            {uid: 12, kind: 'functional', contents: 'b', deleted_at: '2026-01-01'},
        ]),
    )
    await expect(schemeImagesApi.save(12, 'functional', 'x')).rejects.toThrow('несколько записей')
    expect(request).toHaveBeenCalledTimes(1)
})
