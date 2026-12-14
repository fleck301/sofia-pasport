# Архитектура кода

[Главная](../README.md) · [RAG и AI](rag.md) · [Хранилища и API](architecture.md) · [Решения и ограничения](../ENGINEERING.md)

Начать чтение удобно с [`server.py`](../server.py). Здесь создаётся приложение FastAPI, подключается маршрутизатор `/api/sofia` и раздаются файлы из `web/`. Основной сценарий ведёт [`ecosystem.py`](../ecosystem.py). В нём встречаются команды двух кабинетов, журнал и вызовы модели.

## Карта модулей

Блоки на схеме обозначают файлы и функции одного приложения. Стрелки показывают, кто вызывает код или использует его результат.

```mermaid
flowchart TB
    P["motion.html<br/>live.js · motion.js"] -->|JSON| S["server.py<br/>FastAPI"]
    T["index.html<br/>app.js · team-view.js"] -->|JSON| S
    S --> A["ecosystem.py<br/>act · person · team"]
    S --> B["API версий отчётов<br/>passport.py · flow.py"]
    A --> H["profile · history · log"]
    A --> W["advice.py<br/>план практики"]
    A --> N["note_analysis.py<br/>разбор записи"]
    A --> R["retrieval.py<br/>поиск"]
    B --> R
    B --> C[("center.db")]
    H --> J[("sofia30.db")]
    H --> F["questionnaire.py<br/>assessment.py"]
    W --> E["engine.py · infer"]
    N --> E
    R -.->|через обработчик| E
    E --> Q["llama-server"]
    classDef domain fill:#eee9ff,stroke:#8064c7,color:#281753
    class A,H,W,N,F domain
```

Поиск возвращает фрагменты обработчику. Тот решает, какие из них включить в запрос модели. Поэтому [один модуль поиска](../retrieval.py) обслуживает два набора данных с разными правилами доступа к материалам.

| Граница | Точки входа | Ответственность |
| --- | --- | --- |
| Участник | [live.js](../web/sofia/live.js) → [motion.js](../web/sofia/motion.js) | Загрузка профиля, переходы между пятью экранами, отправка команды и обновление интерфейса |
| Команда | [app.js](../web/sofia/app.js) → [team-view.js](../web/sofia/team-view.js) | Общая очередь, карточка человека, Studio и инструменты проверки |
| HTTP | [api-fetch.js](../web/sofia/api-fetch.js) → [server.py](../server.py) → [ecosystem.py](../ecosystem.py) | Маршрутизация, валидация `Action`, проверка ревизии и допустимости операции |
| Анкета | [questionnaire.py](../questionnaire.py) → [assessment.py](../assessment.py) | Ответы, исходные значения, поправки по активным записям и выводы по разделам |
| Профессии | [career_atlas.py](../career_atlas.py) → [role-fit.js](../web/sofia/role-fit.js) → [forest.js](../web/sofia/forest.js) | Сервер формирует набор ролей. Браузер считает совпадение и строит интерактивные ветви |
| Практика | [advice.js](../web/sofia/advice.js) → [memory.js](../web/sofia/memory.js) → [advice.py](../advice.py) | Три задания, сохранённые результаты, продолжение текущего плана или новый цикл |
| Языковая модель | [retrieval.py](../retrieval.py), [engine.py](../engine.py), [note_analysis.py](../note_analysis.py) | Отбор источников, HTTP-запрос к модели, проверка JSON и цитат |
| PDF | [folios.py](../folios.py) → [render-report.mjs](../render-report.mjs) → [deck.js](../web/sofia/deck.js) | Данные страниц, запуск Chromium и печать отчёта |

## Что происходит после сохранения

Кира записывает результат по UX-редактуре. На карте меняется процент, в Studio появляется выполненное задание. Обе проекции используют одно событие. Для сообщения ментору нужно ещё одно действие участника.

```mermaid
sequenceDiagram
    participant UI as Советы и редактор
    participant JS as live.js
    participant A as ecosystem.py
    participant N as note_analysis.py
    participant DB as SQLite
    UI->>JS: noteEditor → save
    JS->>A: POST fact, роль, шаг, текст, ревизия
    A->>A: Проверить роль и текущий план
    A->>N: interpret_note
    N-->>A: Сигналы и признаки активности
    A->>DB: Сверить ревизию и записать fact
    DB-->>A: COMMIT
    A-->>JS: ok
    JS->>A: GET person
    A->>DB: Прочитать события участника
    A->>A: profile → apply_memory
    A-->>JS: Шкалы, записи, план
    JS-->>UI: Шаг с результатом
```

Схема показывает успешную запись. [Отдельная диаграмма](architecture.md#две-вкладки-и-один-результат) разбирает случай, когда между двумя проверками ревизии кто-то успел изменить паспорт.

## Что хранится, а что вычисляется

| Объект | Источник | Когда меняется |
| --- | --- | --- |
| Базовая оценка | [Анкеты](../data/questionnaires.json) и события `survey` | При пересмотре ответов. Сохранение наблюдения оставляет базу сравнения прежней |
| Факт и его происхождение | `log.body` с `chat_ref`, `mentor_ref` или `practice_step`, когда такая связь есть | `fact` добавляет запись. `edit` заменяет её вклад, `forget` исключает его из текущей проекции |
| Текущие шкалы | `profile` → `apply_memory` | При чтении из активных сигналов. Повторный запрос к Qwen для расчёта шкал не нужен |
| Порядок профессий | `mapView` → `fit` в браузере | При изменении текущих шкал или последней значимой записи по роли |
| Активность профессии | [score_activity](../note_analysis.py) и свидетельства практики | По достигнутому этапу, результату и рефлексии. [Формула](architecture.md#как-считаются-показатели) отличается от совпадения с ролью |
| Очередь ментора | `overview`, `pulse` и журнал обращений | Ответ в чат закрывает ожидание. Заметка остаётся в советах. [Сверка SQL](../sql/team_progress.sql) проверяет счётчики независимо от API |

## Где проверять изменения

| Изменение | Ближайшая проверка |
| --- | --- |
| Разбор заметки, приватность, состояние диалога | [test_sofia30.py](../tests/test_sofia30.py) |
| Поиск по версиям, изоляция материалов, запросы модели | [test_retrieval.py](../tests/test_retrieval.py) и [трассировка запроса](../tests/trace_rag.py) |
| Общий результат Python, SQL и JavaScript | [verify_dynamics.py](../tests/verify_dynamics.py) и [compare_roles.mjs](../tests/compare_roles.mjs) |
| Два кабинета и PDF | [verify_browser.py](../tests/verify_browser.py) и [mvp-test.cjs](../tests/mvp-test.cjs) |
| Локальная генерация, чат, план, Inspector и Lab | [verify_mvp.py](../tests/verify_mvp.py) |

У текущей границы есть цена. `ecosystem.act` одновременно проверяет команды, собирает контекст и управляет транзакцией. При подключении второго канала обращений я бы первым вынес обработку диалога и запись событий в отдельные функции с общим правилом проверки ревизии. [План пилота](../ROADMAP.md) показывает, где понадобится адаптер CRM.
