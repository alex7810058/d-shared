# Операции (Operations)

Feature-страница «Операции» приложения DiesSP. Позволяет выбрать агрегат, работать с его акустическими данными, запускать DSP-расчёты сборками и строить графики.

Контракт API — **DiesSP SP08F12** (frontend contract, API `contractVersion: 1`, интерфейс `diaes` через NATS-клиент `diezApi`).

## Вкладки

| Вкладка         | Компонент                                            | Назначение                                                                                                                                                                                                              |
| --------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Акустики**    | `ui/tabs/acoustics/OperationsAcousticsTab.tsx`       | Canonical-каталог периодов и записей по `uid`; выбор точной записи и её периода для последующих расчётов. `measurementSamples` не отправляется в DSP. Удаление сохранённых записей — отдельное подтверждаемое действие. |
| **Расчёты**     | `ui/tabs/calculations/OperationsCalculationsTab.tsx` | Два независимых слота графиков: выбор записи, сборки и типа отображения с автоматическим запросом расчёта и построением графика.                                                                                        |
| **Обработчики** | `ui/tabs/processors/OperationsProcessorsTab.tsx`     | Справочник обработчиков (`getDspProcessors`) и редактор сборок (CRUD через `getDspAssemblies` и связанные методы).                                                                                                      |

Страница рендерится только при выбранном агрегате (`useEquipmentSelection` → `kind === 'unit'`). В шапке — название агрегата; кнопки действий («Обработка сигналов», «Экспорт», «Импорт», «О программе») — заглушки, disabled.

## API-контракты (DIAES)

Все запросы идут через `diezApi.request({iface: apiIfaces.diaes, method, data})` из `@/shared/api`. Ответ — бизнес-объект `Data` (оболочка `{Success, Data}` уже раскрыта клиентом). Схемы ответов валидируются zod-схемами в репозиториях.

Основные методы, используемые feature:

| Метод                                                 | Где используется                                                       | Назначение                                                                                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `getCapabilities`                                     | `api/capabilities-repository.ts`, `hooks/useCapabilities.ts`           | Контракт возможностей сессии: ревизии и kind'ы визуализаторов, display сборок, лимиты. Загружается один раз на сессию. |
| `getAcousticPeriods` / `getAcousticRecords`           | `api/acoustic-catalog-repository.ts`, `hooks/useCanonicalAcoustics.ts` | Canonical-каталог по `uid`: периоды и все страницы записей; `unitId` и `source` не подмешиваются в запросы периодов.   |
| `getAcousticSeries` `view:"full"`                     | `api/acoustic-series-repository.ts`                                    | Исходный вектор/спектр целиком одним запросом (без чанков).                                                            |
| `getAcousticSeries` `view:"fullSpectrum"` + `groupId` | (не задействован в UI пока)                                            | Чтение сохранённой полной группы спектра.                                                                              |
| `getDspVisualization`                                 | `api/dsp-visualization-repository.ts`                                  | Standalone-визуализаторы **без сборки**: `spectrum`, `phase`, `phaseDifference`, `autocorrelation`, `density` и др.    |
| `runDspAssembly` `resultMode:"inline"` + `display`    | `api/dsp-execution-repository.ts`                                      | Расчёт выбранной сборкой с графиком над результатами (`Data.display`).                                                 |
| `getDspAssemblies` / `getDspAssembly` / CRUD          | `api/assembly-repository.ts`                                           | Список и редактор сборок.                                                                                              |
| `getDspProcessors`                                    | `api/processor-repository.ts`                                          | Справочник обработчиков и формы параметров.                                                                            |

Ключевые правила контракта (F12):

- **Один бизнес-запрос = один полный ответ.** Никаких циклов чтения чанков по 8192 отсчёта; лимиты — `maxReplyBytes` из capabilities.
- **Все вычисления на сервере.** Браузер только декодирует base64 (`utils/float-payload.ts`) и строит график. FFT на клиенте запрещено.
- **Три независимых выбора:** источник данных (`source`), физический тип записи (`acsType`/`acsMode`) и `display type` графика. Сборка — необязательный отдельный расчёт.
- **Canonical-выбор по `uid`:** `getAcousticPeriods` получает `{uid,from,till,limit,offset}`, а `getAcousticRecords` — точный период `{uid,source,ts,objectIdKnown,objectId,limit,offset}`. Все страницы читаются по `hasMore`; `unitId` не используется для каталога DSP.
- **Точный selector:** `dspSelector(record, period)` проверяет совпадение `source` и берёт `ts`, `objectIdKnown`, `objectId` из периода, а `payloadSha256` — из записи. Timestamp передаётся строкой с шестью дробными знаками без `Date.toISOString()`. `measurementSamples` не отправляется в DSP.
- **`uid` и точный `unitId` агрегата** передаются вместе в `runDspAssembly` и `getDspVisualization`; для канонического `getAcousticSeries` используется `uid`.
- **С выбранной сборкой** график запрашивается всегда через `runDspAssembly` с полем `display:{kind,options}`; график приходит в **`Data.display.series`**. Отдельный `getDspVisualization` после сборки не вызывается.
- **`DISPLAY_BLOCKED`** — нефатальный отказ графика: показывается причина, primary-результат и сохранение не блокируются.
- **`inlineResults`** используются только для сырого primary-результата, когда `display` не запрошен.

## Поток данных

```
useEquipmentSelection (агрегат)
  → uid / unitId
    → useCanonicalAcoustics → getAcousticPeriods/getAcousticRecords по uid
    → вкладка «Акустики»: точные записи и периоды → zustand-store useOperationsAcousticsSelection
    → вкладка «Расчёты»:
        resolveCanonicalEntries → повторная проверка выбранных записей по canonical-каталогу
        useAssemblies        → список сборок (react-query)
        useCapabilities      → флаги доступности действий
        useGraphRequests     → два React Query query для слотов графиков
            → model/calculations-graph.buildGraphRequest()   (чистая функция: выбор → дескриптор запроса)
            → api/graph-request-repository.executeGraphRequest()
            → api/*-repository                                   (вызов DIAES)
            → model/calculations-graph-response.mapGraphResponse (ответ → модель графика)
```

## Вкладка «Расчёты»

### Два слота графиков

Каждый слот независим: собственный селект типа отображения и React Query query. Графики обновляются автоматически при изменении выбранной строки в «Акустиках», чекбокса сборки или типа отображения; при отсутствии выбранной записи или опции «Не выбрано» график очищается. В хуке `hooks/useGraphRequests.ts` локально хранятся только `displayType1/2`, а состояние запросов находится в React Query.

### Типы отображения и маршрутизация (F12 раздел 0)

Поддерживаются: `Сигнал`, `Спектр`, `Фаза`, `Разность фаз`, `Автокорреляция`, `Плотность распределения`.
Временно disabled: `Биспектры`, `Взаимная корреляция`, `Орбита`, `Полный спектр` (требуют 2 входных сигнала / форму параметров / surface-рендеринг — решения отложены).

Маршрутизация реализована в чистой функции `model/calculations-graph.ts → buildGraphRequest()`:

| Выбор                                                       | Запрос                                                                           |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Сборка + любой график                                       | `runDspAssembly` **с `display:{kind,options}`**; график из `Data.display.series` |
| Сигнал без сборки                                           | `getAcousticSeries view:"full"`                                                  |
| Спектр без сборки, `acsType=2` (сигнал)                     | `getDspVisualization kind:"spectrum"` (сервер делает CalcSpectr)                 |
| Спектр без сборки, `acsType=1` (готовый спектр)             | `getAcousticSeries view:"full"`                                                  |
| Фаза / разность фаз / автокорреляция / плотность без сборки | `getDspVisualization` с соответствующим kind                                     |

Capabilities проверяются в `isGraphRequestEnabled()`: для сборки требуются `dspInlineEnabled` + `assemblyDisplayEnabled`/`assemblyDisplayExtendedEnabled` (F11E/F11F); для standalone — флаги kinds и ревизии (F11C для `spectrum`).

### График и состояние

- `model/calculations-graph-response.ts → mapGraphResponse()` декодирует payload и возвращает `{graphData, yLabel}` для `ui/tabs/calculations/OperationsGraph.tsx` (ECharts line chart).
- `mapStateInfo()` извлекает поля состояния (`status`, `runId`, `cacheRetained`, `saveSupported`, `displayStatus`, `displayReason`) — показываются в панели «Состояние».
- Raw-запись `acsMode=7` (фазовый спектр) подписывается «Фаза, град».

## Структура feature

```
src/pages/operations/
├── api/                          # репозитории: параметры на вход, ответ на выход, zod-схемы
│   ├── acoustic-catalog-repository.ts # canonical period/record catalog by uid
│   ├── acoustic-series-repository.ts
│   ├── dsp-execution-repository.ts   # runDspAssembly + Data.display
│   ├── dsp-visualization-repository.ts
│   ├── graph-request-repository.ts   # dispatcher GraphRequest → ответ GraphResponse
│   ├── capabilities-repository.ts
│   ├── assembly-repository.ts
│   └── processor-repository.ts
├── hooks/                        # React-оркестрация и запросы списков
│   ├── useCanonicalAcoustics.ts  # canonical catalog by uid
│   ├── useOperationsMeasurementData.ts # adapter canonical data for MeasurementSelection
│   ├── useGraphRequests.ts       # два React Query query: автоматические запросы, состояние, логи
│   ├── useCapabilities.ts        # флаги доступности (ревизии F12)
│   ├── useAssemblies.ts
│   └── useOperationsAcousticsSelection.ts  # zustand: выбранные записи
├── model/                        # ЧИСТАЯ бизнес-логика (.ts, без React) — юнит-тестируется
│   ├── calculations-graph.ts         # buildGraphRequest, isGraphRequestEnabled, конфиги
│   ├── calculations-graph-response.ts # mapGraphResponse, mapStateInfo
│   ├── calculations.ts           # DisplayType, dspSelector/toDspSelector/toSeriesSelector
│   ├── canonical-acoustics.ts    # canonical types, keys и resolveCanonicalEntries
│   ├── acoustic-series.ts        # OperationsSpectrumSeries (модель графика)
│   ├── assembly.ts               # AssemblyRecord
│   └── ...
├── ui/                           # Только презентация (JSX)
│   ├── OperationsPage.tsx
│   └── tabs/calculations/        # панели, графики, таб «Расчёты»
└── utils/                        # чистые помощники
    ├── float-payload.ts          # decodeFloatPayload (base64 → Float32/64Array)
    └── aggregate-filter.ts
```

### Архитектурные принципы

1. **Бизнес-логика — в чистых `.ts`-модулях** (`model/`, `utils/`): pure functions без React и без runtime-зависимостей от `@/shared/api`. Их можно юнит-тестировать, импортируя только `.ts` файлы.
2. **JSX — только состояние UI и рендер**: компоненты вызывают pure-функции с параметрами и хуки для оркестрации; своей бизнес-логики не содержат.
3. **Репозитории — тонкий слой API**: параметры на вход, валидированный ответ на выход.

## Отладка

- Все запросы/ответы графиков логируются в консоль браузера:
    - `[API →] <method>` — запрос (параметры)
    - `[API ←] <method>` — ответ
    - `[API ✕] <method>` — ошибка
- Для выгрузки логов в JSON `useGraphRequests` предоставляет опциональный колбэк `onLogEntry` (сейчас не используется; консольные логи выше — основной способ отладки).
- Ответ `getCapabilities` можно посмотреть тем же логом при первом входе в раздел.

## Тестирование

Юнит-тесты писать на чистые функции из `model/` и `utils/` — они не требуют React, JSX или моков `@/shared/api`:

- `buildGraphRequest()` — маршрутизация по матрице F12 (сборка/без сборки, `acsType` ветки спектра)
- `isGraphRequestEnabled()` — проверки capabilities и `configurationSupported`
- `dspSelector()` / `resolveCanonicalEntries()` — точный record+period selector и запрет подмены записи
- `mapGraphResponse()` / `mapStateInfo()` — разбор мок-ответов API, включая `DISPLAY_BLOCKED`
- `decodeFloatPayload()` — декодирование base64 payload

Репозитории можно тестировать моком `@/shared/api` (`diezApi.request`); тестовые файлы в этом scoped-репозитории временно удалены.
