# Операции (Operations)

Feature-страница «Операции» приложения DiesSP. Позволяет выбрать агрегат, работать с его акустическими данными, запускать DSP-расчёты сборками и строить графики.

Контракт API — **DiesSP SP08F12**, дополнение **SP08F13** для длинных display-графиков; API `contractVersion: 1`, интерфейс `diaes` через NATS-клиент `diezApi`.

## Вкладки

| Вкладка | Компонент | Назначение |
| --- | --- | --- |
| **Акустики** | `ui/tabs/acoustics/OperationsAcousticsTab.tsx` | Canonical-каталог периодов и записей по `uid`; выбор точной записи и её периода. Локальные presentation-компоненты сохраняют layout measurement-selection. `measurementSamples` не отправляется в DSP. |
| **Расчёты** | `ui/tabs/calculations/OperationsCalculationsTab.tsx` | Два независимых слота графиков: выбор записи, сборки и типа отображения с автоматическим запросом и построением графика. |
| **Обработчики** | `ui/tabs/processors/OperationsProcessorsTab.tsx` | Справочник обработчиков и редактор сборок через operations-local API repositories. |

Страница рендерится только при выбранном агрегате (`useEquipmentSelection` → `kind === 'unit'` и корректный numeric `uid`). Кнопки actions в шапке — disabled-заглушки.

## API-контракты (DIAES)

Все запросы идут через `diezApi.request({iface: apiIfaces.diaes, method, data})`. Оболочка `{Success, Data}` раскрывается клиентом; при `Success:false` сообщается server `Message`. Ответы проверяются zod-схемами в operations-local repositories. Методные имена и query keys для этой feature объявляются локально.

| Метод | Где используется | Назначение |
| --- | --- | --- |
| `getCapabilities` | `api/capabilities-repository.ts`, `hooks/useCapabilities.ts` | Ревизии и kinds визуализаторов, display сборок, ограничения ответа. |
| `getAcousticPeriods` / `getAcousticRecords` | `api/acoustic-catalog-repository.ts`, `hooks/useCanonicalAcoustics.ts` | Canonical-каталог по `uid`, все страницы через `hasMore`, частичные ошибки по периодам. |
| `getAcousticSeries` `view:"full"` | `api/acoustic-series-repository.ts` | Полный сырой вектор/спектр одним ответом, без chunk-цикла. |
| `getDspVisualization` | `api/dsp-visualization-repository.ts` | Standalone-визуализаторы без выбранной сборки. |
| `runDspAssembly` `resultMode:"inline"` + `display` | `api/dsp-execution-repository.ts` | Расчёт сборкой и график в `Data.display.series` (SP08F12/SP08F13). |
| `getDspAssemblies` / CRUD | `api/assembly-repository.ts` | Каталог и редактор сборок. |
| `getDspProcessors` | `api/processor-repository.ts` | Справочник обработчиков и parameters форм. |
| `deleteAcousticRecords` | `api/acoustic-delete-repository.ts`, `hooks/useOperationsAcousticDeletion.ts` | Подтверждённое удаление saved measurements с operations-local cache invalidation. |

### Ключевые правила контракта

- **Один бизнес-запрос = один полный ответ.** Нет чтения 8192-отсчётных чанков и клиентского FFT. Браузер только декодирует base64 и renders график.
- **Canonical loading по `uid`:** `getAcousticPeriods` получает `{uid,from,till,limit,offset}` без `source`/`unitId`; `getAcousticRecords` — `{uid,source,ts,objectIdKnown,objectId,limit,offset}` без `unitId`/`acsType`.
- **Точный selector:** `dspSelector(record, period)` бросает `Source mismatch` при несовпадении source и берёт `ts`, `objectIdKnown`, `objectId` из периода. Timestamp сохраняется строкой с шестью дробными UTC цифрами, без `Date.toISOString()`.
- **periodIndex:** для одиночной записи используется её selected period; для mass selection — `periods[record.periodIndex]`. Некорректный индекс вызывает явную ошибку.
- **SHA:** archive scalar использует `payloadSha256:null`; vector и `savedMeasurements` обязаны использовать исходный `payloadSha256` из ответа. Отсутствие SHA для DSP — ошибка, а не подмена `null`.
- **`uid` и exact selected `unitId`** передаются вместе в `runDspAssembly` и `getDspVisualization`; canonical `getAcousticSeries` использует `uid`.
- **Сборка:** всегда `runDspAssembly` с `display:{kind,options}` и текущими `id`/`revision` как `expectedRevision`; `configurationSupported` проверяется. standalone `getDspVisualization` после сборки не вызывается.
- **`DISPLAY_BLOCKED`** — нефатальный отказ графика: показывается `reason`, без graph и raw fallback.
- **`inlineResults`** используются только для raw primary result, когда display не запрошен.
- **Отложено:** two-input `fullSpectrum`/`crossCorrelation`/`orbit`, orbit parameter form, bicoherence и другие визуализации.

## Поток данных

```
useEquipmentSelection (агрегат)
  → uid / unitId
    → useCanonicalAcoustics → getAcousticPeriods/getAcousticRecords по uid
    → OperationsAcousticsTab: локальные presentation-компоненты и exact selection
    → operations-scoped Zustand selection
    → OperationsCalculationsTab / useCalculationSelection
        resolveCanonicalEntries → повторная проверка по canonical-каталогу
        useAssemblies / useCapabilities
        useGraphRequests → два React Query query для слотов
            → model/calculations-graph.buildGraphRequest()
            → api/graph-request-repository.executeGraphRequest()
            → model/calculations-graph-response.mapGraphResponse()
```

## Вкладка «Расчёты»

Каждый слот имеет собственный `displayType` и React Query query. Запросы выполняются автоматически при изменении записи, сборки или display type; пустой selected row или `none` очищает график. Явный повторный запрос после canonical/assemblies refetch выполняется через `refetch()` активных queries. Query keys содержат `userId`, поэтому кэш не переиспользуется между сессиями.

Capabilities fail-closed: пока capabilities не загружены или запрос не удался, graph actions не включены, а ошибка показывается в состоянии. `configurationSupported` и совместимость `recordKind`/`acsType` проверяются до запроса.

`mapGraphResponse()` возвращает `{graphData, yLabel, error}`. Декодирование payload и некорректная ось дают понятную ошибку вместо silent `null`. Многосeries/многорезультатные ответы не выбираются произвольно по первому элементу. `DISPLAY_BLOCKED` остаётся нефатальным и показывает причину в панели состояния.

## Структура feature

```
src/pages/operations/
├── api/                         # operations-local API repositories и query keys
├── hooks/                       # React Query orchestration и selection state
│   ├── useCanonicalAcoustics.ts
│   ├── useOperationsMeasurementData.ts
│   ├── useOperationsAcousticDeletion.ts
│   ├── useOperationsSpectraSelection.ts
│   └── useGraphRequests.ts
├── model/                       # pure business logic (.ts)
├── ui/tabs/acoustics/           # локальные presentation-компоненты acoustics
└── utils/                       # pure selectors, formatting, payload decoding
```

## Отладка

- Полные base64 payload и ответы графиков не логируются.
- `onLogEntry` получает request parameters и metadata summary response (`status`, counts, display status); ошибки записываются в `console.error` с методным именем.
- Canonical partial errors содержат server message и доступны для explicit retry.

## Тестирование

Новый набор тестов Operations покрывает pure selectors и graph routing, mapping graph responses, float payload decoder, canonical/DSP repositories, spectra view set, assembly и graph hooks, а также wiring `OperationsCalculationsTab`. Старые chunk-ориентированные тесты не восстанавливались: новый набор написан под текущий contract SP08F12/SP08F13.

Тестовые файлы добавлены, но в текущей правке typecheck, lint, tests и build не запускались.
