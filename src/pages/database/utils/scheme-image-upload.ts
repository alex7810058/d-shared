/** Проверяет, что SVG в data URL содержит корректный XML и корневой элемент svg. */
export function validateSchemeSvg(url: string): void {
    const data = url.slice(url.indexOf(',') + 1)
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
    const xml = new DOMParser().parseFromString(
        new TextDecoder('utf-8', {fatal: true}).decode(bytes),
        'image/svg+xml',
    )
    if (xml.documentElement.localName !== 'svg' || xml.querySelector('parsererror'))
        throw Error('Неверный SVG')
}
