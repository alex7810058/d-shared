import {clsx, type ClassValue} from 'clsx'
import {twMerge} from 'tailwind-merge'

/** Объединяет условные CSS-классы и разрешает конфликты Tailwind. */
export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}
