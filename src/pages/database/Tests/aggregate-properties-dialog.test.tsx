import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {diagnosisRepository} from '@/entities/diagnosis'
import {diezApi, queryClient, apiMethods} from '@/shared/api'

import {AggregatePropertiesDialog} from '../ui/actions/AggregatePropertiesDialog'

const record = {
    contractVersion: 3,
    id: 1,
    unitid: 'id',
    name: 'Насос',
    isVertical: false,
    propertiesPersisted: true,
    rawMaxInspectIntervalDays: 100,
    properties: {
        templateName: 'Эталон',
        masterShaftNo: null,
        maxInspectIntervalDays: 100,
        monitoring: false,
        reportId: 7,
        sourceTemplateUnitId: 2,
    },
    availableMasterShafts: [],
    warnings: [],
}
beforeEach(() => {
    vi.spyOn(diagnosisRepository, 'getLatest').mockResolvedValue(null)
})
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})
test('заголовок свойств остаётся за пределами прокручиваемой формы', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) => parse(record))
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={() => {}} />
        </AppProviders>,
    )
    await screen.findByLabelText('Эталон')
    const title = screen.getByRole('heading', {name: 'Свойства агрегата'})
    expect(title.parentElement).toHaveAttribute('data-slot', 'dialog-content')
    expect(screen.getByLabelText('Эталон').closest('[data-slot="scroll-area"]')).not.toBeNull()
})
test('показывает только идентификатор эталона без возможности редактирования', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) =>
        parse(
            request.method === apiMethods.getOne ? {id: 1, tcatalog: 'ABC - Имя эталона'} : record,
        ),
    )
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={() => {}} />
        </AppProviders>,
    )
    const input = await screen.findByLabelText('Эталон')
    expect(input).toHaveValue('ABC')
    expect(input).toHaveAttribute('readonly')
    expect(screen.queryByLabelText('Имя связи с эталоном')).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue(record.properties.templateName)).not.toBeInTheDocument()
})
test('читает код старого эталона из свойств без повторной загрузки агрегата', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse({...record, tcatalog: 'ABC - Имя эталона'}))
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={() => {}} />
        </AppProviders>,
    )
    expect(await screen.findByLabelText('Эталон')).toHaveValue('ABC')
    expect(request).toHaveBeenCalledTimes(1)
})
test('для агрегата из R13 показывает ключ исходного эталона без обращения к старому идентификатору', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.getProperties) throw Error('Неожиданный запрос')
        return parse({...record, sourceEtalon: {etalonId: 1, revision: 2}})
    })
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={() => {}} />
        </AppProviders>,
    )
    expect(await screen.findByLabelText('Эталон')).toHaveValue('1')
    expect(request).toHaveBeenCalledTimes(1)
})
test('закрывает свойства с прежней проверкой после подтверждения записи', async () => {
    const success = vi.spyOn(toast, 'success').mockReturnValue('test')
    const close = vi.fn<() => void>()
    let saved = record
    const spy = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.updateProperties) saved = {...record, name: 'Новое'}
        if (request.method === apiMethods.getList)
            return parse([
                {
                    id: 1,
                    name: saved.name,
                    deleted_at: null,
                    blocks: [],
                    shafts: [],
                    fulcrums: [],
                    transmissions: [],
                },
            ])
        if (request.method === apiMethods.validateConfiguration)
            return parse({
                contractVersion: 2,
                status: 'incomplete',
                validationComplete: false,
                issues: [],
                warnings: [],
                unchecked: ['Правила передач'],
            })
        return parse(request.method === apiMethods.getOne ? {id: 1, tcatalog: 'ABC'} : saved)
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={close} />
        </AppProviders>,
    )
    const input = await screen.findByLabelText('Название')
    expect(screen.queryByText(/пиктограмма/i)).not.toBeInTheDocument()
    await user.clear(input)
    await user.click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
    expect(await screen.findByText('Правила передач')).toBeInTheDocument()
    expect(screen.getByText(/Проверка неполная/)).toBeInTheDocument()
    expect(
        screen.getByRole('dialog', {name: 'Результаты проверки конфигурации'}),
    ).toHaveTextContent('Правила передач')
    await user.keyboard('{Escape}')
    expect(input).toHaveValue('')
    await user.type(input, 'Новое')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(spy).toHaveBeenCalledWith(
            expect.objectContaining({
                method: apiMethods.updateProperties,
                data: {id: 1, properties: {name: 'Новое'}},
            }),
            expect.any(Function),
        ),
    )
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(success).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).not.toHaveTextContent(
        /Конфигурация изменена|Свойства сохранены|BIRT/,
    )
})

test.each([undefined, 7])(
    'проверяет черновик без записи, задающий вал %s',
    async (masterShaftNo) => {
        const {ConfigurationCheck} = await import('../ui/actions/ConfigurationCheck')
        const draft = {
            id: 1,
            name: 'Насос',
            deleted_at: null,
            blocks: [{id: 'b', maxSpeed: '0', foMin: 0, foMax: '0.0', maintenancePeriod: '9000'}],
            shafts: masterShaftNo ? [{id: 's', number: String(masterShaftNo)}] : [],
            fulcrums: [],
            transmissions: [],
        }
        const spy = vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
            parse({
                contractVersion: 2,
                status: 'incomplete',
                validationComplete: false,
                issues: [],
                warnings: [],
                unchecked: ['Проверка передач'],
            }),
        )
        const user = userEvent.setup()
        render(<ConfigurationCheck id={1} draft={draft} masterShaftNo={masterShaftNo} />)
        await user.click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
        await screen.findByText('Проверка передач')
        const unit = {...draft, blocks: [{id: 'b', maxSpeed: 0, btwRepair: 9000}]}
        expect(spy).toHaveBeenCalledWith(
            expect.objectContaining({
                method: apiMethods.validateConfiguration,
                data: {strict: true, unit, ...(masterShaftNo && {masterShaftNo})},
            }),
            expect.any(Function),
        )
        expect(screen.getByText(/Проверена конфигурация из редактора/)).toBeInTheDocument()
    },
)

test.each([undefined, 2])(
    'показывает ошибку детали в общей проверке, ревизия эталона %s',
    async (standardRevision) => {
        const {ConfigurationCheck} = await import('../ui/actions/ConfigurationCheck')
        const detail =
            'Блок «Насос», дефект «Масляная вибрация», опора № 1. Требуется «подшипник скольжения» № 1. Элемент отсутствует или имеет другой тип.'
        vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
            parse({
                ...(standardRevision
                    ? {contractVersion: 1, revision: standardRevision, etalonId: 1}
                    : {contractVersion: 2}),
                status: 'invalid',
                validationComplete: true,
                issues: [
                    {
                        code: 'DIAGNOSTIC_STATE_TARGET_MISSING',
                        path: 'possible_defects[0].fulcrumIds[0]',
                        detail,
                    },
                ],
                warnings: [],
                unchecked: [],
            }),
        )
        render(<ConfigurationCheck id={1} standardRevision={standardRevision} />)
        await userEvent.setup().click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
        expect(await screen.findByText(detail)).toBeInTheDocument()
    },
)

test.each([true, false])(
    'сохраняет предупреждения о значках при проверке агрегата, схема доступна %s',
    async (available) => {
        const {ConfigurationCheck} = await import('../ui/actions/ConfigurationCheck')
        const defect = {name: 'Износ', probability: 80, strength: 2, parameters: []}
        vi.mocked(diagnosisRepository.getLatest).mockResolvedValue({
            date: '2026-12-01',
            partial: false,
            blocks: [
                {
                    name: 'Блок',
                    defects: [defect, {...defect, probabilityLevel: 2, strengthLevel: 1}],
                },
            ],
        })
        const images = vi.spyOn(schemeImagesApi, 'load')
        if (available) images.mockResolvedValue({functional: 'scheme', cinematic: ''})
        else images.mockRejectedValue(Error('Схема недоступна'))
        vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
            parse({
                contractVersion: 2,
                status: 'valid',
                validationComplete: true,
                issues: [],
                warnings: [],
                unchecked: [],
            }),
        )
        const draft = {
            id: 1,
            name: 'Насос',
            deleted_at: null,
            blocks: [],
            shafts: [],
            fulcrums: [],
            transmissions: [],
        }
        render(<ConfigurationCheck id={1} draft={draft} />)
        await userEvent.setup().click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
        expect(await screen.findByText(/недостаточно данных для выбора значка/)).toBeVisible()
        const message = available
            ? /положение части значков.*функциональной/
            : /Не удалось проверить значки последнего диагноза/
        expect(screen.getByText(message)).toBeVisible()
        expect(screen.getByText(/Обнаруженные ошибки: 0/)).toBeVisible()
    },
)

test('показывает предупреждения и полный результат ответа V2', async () => {
    const {ConfigurationCheck} = await import('../ui/actions/ConfigurationCheck')
    vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
        parse({
            contractVersion: 2,
            status: 'valid',
            validationComplete: true,
            issues: [],
            warnings: [{code: 'WARNING', path: 'blocks[0]', detail: 'Проверить параметры'}],
            unchecked: [],
        }),
    )
    render(<ConfigurationCheck id={1} />)
    await userEvent.setup().click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
    expect(await screen.findByText(/Проверка завершена/)).toBeInTheDocument()
    expect(screen.getByText('Проверить параметры')).toBeInTheDocument()
})

test('показывает ошибки у полей и убирает после исправления', async () => {
    const spy = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_request, parse) => parse(record))
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={() => {}} />
        </AppProviders>,
    )
    const name = await screen.findByLabelText('Название')
    await user.clear(name)
    const period = screen.getByLabelText('Макс. период между осмотрами (дней)')
    await user.clear(period)
    await user.type(period, '-1')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByText('Введите название агрегата.')).toBeInTheDocument()
    expect(screen.getByText('Укажите число от 0 до 32767.')).toBeInTheDocument()
    expect(spy).not.toHaveBeenCalledWith(
        expect.objectContaining({method: apiMethods.updateProperties}),
        expect.anything(),
    )
    await user.type(name, 'Насос')
    await user.clear(period)
    await user.type(period, '90')
    await waitFor(() =>
        expect(screen.queryByText('Введите название агрегата.')).not.toBeInTheDocument(),
    )
    await waitFor(() =>
        expect(screen.queryByText('Укажите число от 0 до 32767.')).not.toBeInTheDocument(),
    )
})

test.each([null, 7])(
    'первый вал предложен, очистка не сохраняет пустой выбор (ранее %s)',
    async (saved) => {
        const availableMasterShafts = [{id: 'one', blockId: 'b', number: 7}]
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
            parse({
                ...record,
                sourceEtalon: {etalonId: 1, revision: 1},
                availableMasterShafts,
                properties: {...record.properties, masterShaftNo: saved},
            }),
        )
        const user = userEvent.setup()
        render(
            <AppProviders>
                <AggregatePropertiesDialog id={1} close={() => {}} />
            </AppProviders>,
        )
        const master = await screen.findByRole('combobox', {name: 'Задающий вал'})
        expect(master).toHaveTextContent('Вал 7')
        await user.click(master)
        await user.click(screen.getByRole('option', {name: 'Не выбран'}))
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        expect(await screen.findByText('Выберите задающий вал.')).toBeVisible()
        expect(request.mock.calls.some(([r]) => r.method === apiMethods.updateProperties)).toBe(
            false,
        )
    },
)

test('до записи проверяет состав машины с выбранным в свойствах валом и именем', async () => {
    const user = userEvent.setup()
    const availableMasterShafts = [1, 2].map((number) => ({
        number,
        blockId: 'Блок',
        id: String(number),
    }))
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getProperties)
            return parse({
                ...record,
                availableMasterShafts,
                sourceEtalon: {etalonId: 8, revision: 1},
                properties: {...record.properties, masterShaftNo: 1},
            })
        if (args.method === apiMethods.getList)
            return parse([
                {
                    id: 1,
                    name: record.name,
                    deleted_at: null,
                    blocks: [{id: 'Блок'}],
                    shafts: availableMasterShafts,
                    fulcrums: [],
                    transmissions: [],
                },
            ])
        return parse({
            contractVersion: 2,
            status: 'incomplete',
            validationComplete: false,
            issues: [],
            warnings: [],
            unchecked: ['Скорость'],
        })
    })
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={() => {}} />
        </AppProviders>,
    )
    await user.type(await screen.findByLabelText('Название'), ' 2')
    await user.click(screen.getByRole('combobox', {name: 'Задающий вал'}))
    await user.click(screen.getByRole('option', {name: 'Вал 2'}))
    await user.click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
    expect(await screen.findByText('Скорость')).toBeVisible()
    await user.click(screen.getByRole('combobox', {name: 'Задающий вал'}))
    await user.click(screen.getByRole('option', {name: 'Вал 1'}))
    expect(screen.getByText('Скорость')).toBeVisible()
    expect(request.mock.lastCall?.[0]).toMatchObject({
        method: apiMethods.validateConfiguration,
        data: {
            strict: true,
            masterShaftNo: 2,
            unit: {name: 'Насос 2', id: 1, shafts: availableMasterShafts},
        },
    })
    expect(request.mock.calls.some(([r]) => r.method === apiMethods.updateProperties)).toBe(false)
})

test('протокол ручной проверки показывает ошибки и причины пропусков без служебных обозначений', async () => {
    const {ConfigurationCheck} = await import('../ui/actions/ConfigurationCheck')
    const blockId = 'bk_50c85f5d-ec59-45cb-a762-7b00bf14bf75'
    vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) =>
        parse({
            contractVersion: 2,
            status: 'invalid',
            validationComplete: false,
            issues: [
                {
                    code: 'BLOCK_MAX_SPEED_MISSING',
                    path: 'blocks[0]',
                    detail: 'Для блока "' + blockId + '" не задана максимальная виброскорость',
                    blockId,
                },
                {
                    code: 'SHAFT_BLOCK_UNRESOLVED',
                    path: 'shafts[2]',
                    detail: 'Не найдена ссылка на блок у вала sh3',
                    shaftId: 'sh3',
                },
            ],
            warnings: [],
            unchecked: [
                'blocks[0].foMax: не удалось определить значение поля «Верхняя граница поиска частоты».',
            ],
        }),
    )
    render(<ConfigurationCheck id={1} />)
    await userEvent.setup().click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
    const result = await screen.findByText(/Проверка неполная/)
    expect(result.parentElement).toHaveTextContent('не задана максимальная виброскорость')
    expect(result.parentElement).toHaveTextContent('Верхняя граница поиска частоты')
    expect(result.parentElement).toHaveTextContent('Не найдена ссылка на блок у вала')
    expect(result.parentElement).not.toHaveTextContent(
        /bk_|50c85f5d|sh3|blocks|shafts|SHAFT_|BLOCK_/,
    )
})

test('сохраняет введённые свойства при отказе и не закрывает окно до подтверждения записи', async () => {
    const close = vi.fn<() => void>()
    let resolve!: () => void
    const response = new Promise<void>((done) => {
        resolve = done
    })
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.updateProperties) {
            await response
            throw Error('Нет ответа')
        }
        return parse({...record, sourceEtalon: {etalonId: 1, revision: 2}})
    })
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={close} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    const input = await screen.findByLabelText('Название')
    await user.type(input, ' 2')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(input).toBeDisabled()
    await user.keyboard('{Escape}')
    expect(close).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', {name: 'Закрыть'})).not.toBeInTheDocument()
    resolve()
    expect(
        await screen.findByRole('button', {name: 'Перечитать сохранённые свойства'}),
    ).toBeEnabled()
    expect(input).toBeEnabled()
    expect(input).toHaveValue('Насос 2')
    await user.click(screen.getByRole('button', {name: 'Перечитать сохранённые свойства'}))
    await waitFor(() =>
        expect(screen.queryByRole('button', {name: 'Перечитать сохранённые свойства'})).toBeNull(),
    )
    const update = screen.getByRole('button', {name: 'Обновление данных'})
    expect(input).toHaveValue('Насос 2')
    expect(update).toBeDisabled()
    await user.type(input, '{Backspace}{Backspace}')
    expect(update).toBeEnabled()
    expect(close).not.toHaveBeenCalled()
})

test('обмен из карточки требует сохранённых свойств агрегата', async () => {
    const user = userEvent.setup()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) =>
            parse({...record, sourceEtalon: {etalonId: 8, revision: 1}}),
        )
    render(
        <AppProviders>
            <AggregatePropertiesDialog id={1} close={() => {}} />
        </AppProviders>,
    )
    const update = await screen.findByRole('button', {name: 'Обновление данных'})
    expect(update).toBeEnabled()
    const input = screen.getByLabelText('Название')
    await user.type(input, '2')
    expect(update).toBeDisabled()
    await user.click(update)
    expect(input).toHaveValue('Насос2')
    expect(request).toHaveBeenCalledTimes(1)
    await user.type(input, '{Backspace}')
    expect(update).toBeEnabled()
    await user.click(screen.getByRole('combobox', {name: 'Шаблон протокола'}))
    await user.click(await screen.findByRole('option', {name: 'Использовать шаблон по умолчанию'}))
    expect(update).toBeDisabled()
})
