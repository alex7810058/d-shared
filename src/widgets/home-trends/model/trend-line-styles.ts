import {z} from 'zod'

// Порядок и значения из ChooseColorDlg, HstLine и Color.cpp.
export const lineColors = {
    Коричневый: '#800000',
    'Тёмно-зелёный': '#008000',
    Горчичный: '#808000',
    Синий: '#000080',
    'Тёмно-пурпурный': '#800080',
    Морской: '#008080',
    'Светло-серый': '#c0c0c0',
    Серый: '#808080',
    Красный: '#ff0000',
    Зелёный: '#00ff00',
    Жёлтый: '#ffff00',
    Голубой: '#0000ff',
    Пурпурный: '#ff00ff',
    'Морской волны': '#00ffff',
    Чёрный: '#000000',
}
export const lineStyles = {
    Сплошная: 'solid',
    Прерывистая: 'dashed',
    Точки: 'dotted',
    'Тире-точка': [10, 4, 2, 4],
    'Тире-две точки': [10, 4, 2, 4, 2, 4],
}
export const lineSchema = z.object({
    color: z.enum(Object.keys(lineColors) as Array<keyof typeof lineColors>).or(z.literal('')),
    style: z.enum(Object.keys(lineStyles) as Array<keyof typeof lineStyles>),
})
export type LineStyle = z.infer<typeof lineSchema>
const savedStyles = z.array(z.tuple([z.string(), lineSchema]))

function storageKey(userId: number) {
    return `diez.workspace.${userId}.trend-lines`
}

/** Восстанавливает оформление по имени исходного ряда, независимо от выбранной группы и периода. */
export function readLineStyles(userId?: number): Map<string, LineStyle> {
    if (userId === undefined) return new Map()
    try {
        return new Map(
            savedStyles.parse(JSON.parse(localStorage.getItem(storageKey(userId)) ?? '[]')),
        )
    } catch {
        return new Map()
    }
}

/** Сохраняет выбор только для текущего пользователя. */
export function saveLineStyles(userId: number | undefined, styles: Map<string, LineStyle>) {
    if (userId === undefined) return
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify([...styles]))
    } catch {
        // При недоступном хранилище выбор действует до закрытия графика.
    }
}
