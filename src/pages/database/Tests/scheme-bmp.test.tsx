import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {MemoryRouter} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AggregateSchemes} from '../ui/schemes/AggregateSchemes'
import {SchemeImageControls} from '../ui/schemes/SchemeImageControls'

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

test('выбранный BMP отображается в редакторе схемы', async () => {
    class ImageStub {
        naturalWidth = 320
        naturalHeight = 180
        onload: (() => void) | null = null
        set src(_value: string) {
            this.onload?.()
        }
    }
    vi.stubGlobal('Image', ImageStub)
    function Editor() {
        const [images, setImages] = useState({functional: '', cinematic: ''})
        return (
            <MemoryRouter>
                <AggregateSchemes
                    unit={{
                        id: 1,
                        name: 'Тест',
                        deleted_at: null,
                        blocks: [],
                        shafts: [],
                        fulcrums: [],
                        transmissions: [],
                    }}
                    images={images}
                    onImageChange={(kind, value) =>
                        setImages((current) => ({...current, [kind]: value}))
                    }
                />
            </MemoryRouter>
        )
    }
    render(<Editor />)
    await userEvent
        .setup()
        .upload(
            screen.getByLabelText('Загрузить изображение'),
            new File(['BM'], 'sample.bmp', {type: 'image/bmp'}),
        )
    expect(await screen.findByAltText('Функциональная схема')).toHaveAttribute(
        'src',
        expect.stringMatching(/^data:image\/bmp;base64,/),
    )
})

test('BMP подходящего размера попадает в черновик без преобразования', async () => {
    class ImageStub {
        naturalWidth = 320
        naturalHeight = 180
        onload: (() => void) | null = null
        set src(_value: string) {
            this.onload?.()
        }
    }
    vi.stubGlobal('Image', ImageStub)
    const onChange = vi.fn<(value: string) => void>()
    render(<SchemeImageControls image="" onChange={onChange} />)
    const input = screen.getByLabelText('Загрузить изображение')
    expect(input).toHaveAttribute('accept', expect.stringContaining('image/bmp'))
    await userEvent.setup().upload(input, new File(['BMтест'], 'sample.bmp', {type: 'image/bmp'}))
    await waitFor(() =>
        expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^data:image\/bmp;base64,/)),
    )
})

test('большой BMP после подтверждения уменьшается в PNG', async () => {
    class ImageStub {
        naturalWidth = 1600
        naturalHeight = 900
        onload: (() => void) | null = null
        set src(_value: string) {
            this.onload?.()
        }
    }
    vi.stubGlobal('Image', ImageStub)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: vi.fn<CanvasRenderingContext2D['drawImage']>(),
    } as unknown as CanvasRenderingContext2D)
    const exportImage = vi
        .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
        .mockReturnValue('data:image/png;base64,cG5n')
    const onChange = vi.fn<(value: string) => void>()
    const user = userEvent.setup()
    render(<SchemeImageControls image="" onChange={onChange} />)
    await user.upload(
        screen.getByLabelText('Загрузить изображение'),
        new File(['BM'], 'large.bmp', {type: 'image/bmp'}),
    )
    expect(await screen.findByRole('dialog', {name: 'Уменьшить изображение?'})).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Уменьшить'}))
    expect(exportImage).toHaveBeenCalledWith('image/png', 0.95)
    expect(onChange).toHaveBeenCalledWith('data:image/png;base64,cG5n')
})
