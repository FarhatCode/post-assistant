# oc-service

HTTP-обёртка над `opencode serve`, чтобы бесплатная модель
`opencode/deepseek-v4.1-flash-free` использовалась из скриптов как обычный
HTTP-сервис: один процесс, сессии с сохранением контекста, OpenAI-совместимый
эндпоинт.

Почему не прямой API OpenCode: у Zen free-tier модели пускают только клиент
OpenCode (`403 FreeTierError` при обычном HTTP). Здесь запросы идут через
локальный `opencode serve`, поэтому тариф работает.

## Файлы

| Файл | Назначение |
|---|---|
| `oc_service.py` | сам сервис (только стандартная библиотека Python 3.9+) |
| `oc_service.cmd` | запуск в один клик (ставит UTF-8) |
| `ask-ai.ps1` / `ask-ai.py` | простые one-shot вызовы через CLI, без сервера |

## Быстрый старт

```bat
oc_service.cmd
```

Первый запуск создаёт `%APPDATA%\opencode-service\config.json` (пароль к
opencode-серверу, порты, рабочая папка) и `sessions.json` (карта сессий).
Дальше сервис сам поднимает `opencode serve` на `127.0.0.1:4096` и слушает
`http://127.0.0.1:4097`.

Проверка:

```powershell
curl.exe http://127.0.0.1:4097/health
```

## Эндпоинты

### POST /ask

```powershell
$body = @{ prompt = "Привет"; session = "my-chat" } | ConvertTo-Json
Invoke-RestMethod http://127.0.0.1:4097/ask -Method Post -Body $body -ContentType application/json
```

```json
{
  "text": "Привет!",
  "session": "my-chat",
  "session_id": "ses_...",
  "model": "opencode/deepseek-v4.1-flash-free",
  "finish_reason": "stop",
  "usage": { "prompt_tokens": 58, "completion_tokens": 3, "total_tokens": 61 }
}
```

Поля запроса: `prompt` (обязательно), `session` (ключ диалога, по умолчанию
`default`), `model` (например `deepseek-v4.1-flash-free` или
`opencode/deepseek-v4.1-flash-free`).

### POST /v1/chat/completions

OpenAI-совместимый. Поддерживает `stream: true` (SSE; текст приходит после
завершения генерации, разбитый на чанки).

Как выбирается режим:

- **без ключа сессии** (нет `X-Session-Id`/`user`/`session`) — stateless:
  вся присланная переписка (system + история) склеивается в промпт, сессия
  создаётся на один запрос и удаляется. Это правильный режим для OpenClaw и
  любых OpenAI-клиентов, которые сами шлют историю.
- **с ключом сессии** — история хранится в opencode, клиент шлёт только новую
  реплику (как `/ask`).

```python
from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:4097/v1", api_key="unused")
r = client.chat.completions.create(
    model="deepseek-v4.1-flash-free",
    messages=[{"role": "user", "content": "Привет"}],
)
print(r.choices[0].message.content)
```

## Интеграция с OpenClaw

OpenClaw умеет кастомные OpenAI-совместимые провайдеры, поэтому сервис
подключается как обычный провайдер:

```json5
{
  models: {
    mode: "merge",
    providers: {
      ocfree: {
        baseUrl: "http://127.0.0.1:4097/v1",
        api: "openai-completions",
        auth: "none",
        timeoutSeconds: 300,
        models: [
          { id: "deepseek-v4.1-flash-free", name: "DeepSeek V4.1 Flash Free (oc-service)" }
        ]
      }
    }
  },
  agents: {
    defaults: { model: { primary: "ocfree/deepseek-v4.1-flash-free" } }
  }
}
```

Важно: активный конфиг может лежать не в `%USERPROFILE%\.openclaw`, а в
профиле, который показывает `openclaw config file` — правь именно его.

Проверка:

```powershell
openclaw models list --provider ocfree
openclaw infer model run --model ocfree/deepseek-v4.1-flash-free --prompt "Reply: OK" --json
```

Прямой реф `opencode/deepseek-v4.1-flash-free` (без `ocfree/`) в OpenClaw не
работает для free-tier — только через этот сервис.

### Служебные

| Метод | Путь | Что делает |
|---|---|---|
| GET | `/health` | статус + инфо opencode-сервера |
| GET | `/v1/models` | доступные модели |
| GET | `/sessions` | какие ключи сессий заведены |
| DELETE | `/sessions/{key}` | забыть сессию (удаляет и на сервере) |

Ключ сессии берётся из `X-Session-Id`, поля `user` или `session`.
Контекст хранится на стороне opencode, клиент присылает только новое
сообщение — всю историю каждый раз передавать не нужно.

## Флаги запуска

```
python oc_service.py --port 4097 --opencode-port 4096 --model deepseek-v4.1-flash-free
python oc_service.py --workdir C:\work --no-autostart   # использовать уже запущенный сервер
python oc_service.py --print-config                      # показать конфиг (пароль скрыт)
python oc_service.py --forget-sessions                   # сбросить карту сессий
```

`--workdir` важен: от него зависит, какие модели видит opencode.

## Автозапуск (Windows, по желанию)

```bat
schtasks /create /tn "OC Service" /sc onlogon /rl highest ^
  /tr "cmd /c cd /d C:\Users\user\Documents\Default Project && oc_service.cmd"
```

Удалить: `schtasks /delete /tn "OC Service" /f`.

## Ограничения

- Сервис слушает только loopback и не имеет собственной авторизации — не
  выставляй его наружу. Пароль к opencode-серверу лежит в `config.json`.
- Function calling / `tools` не пробрасываются: принимаются только текстовые
  сообщения (`system`, `user`, `assistant`, `tool` как текст). Модель ответит
  текстом, но не будет вызывать инструменты OpenClaw.
- Бесплатный тариф: лимиты и сам список моделей могут меняться. Если модель
  пропала, сервис напишет об этом в лог и вернёт ошибку на запрос.
- Один запрос на ключ сессии выполняется за раз (остальные ждут), потому что
  opencode-сессия не умеет параллельные ходы.
- `stream` — не настоящая потоковая генерация, а корректный SSE поверх готового
  ответа.
