#!/usr/bin/env python3
"""oc_service.py - HTTP-обёртка над `opencode serve` для бесплатной модели.

Один долгоживущий процесс:
  * при старте поднимает (или переиспользует) `opencode serve` на 127.0.0.1;
  * держит сессии в памяти, поэтому контекст диалога сохраняется;
  * отдаёт два интерфейса:
      POST /ask                    - нативный: {prompt, session?, model?} -> {text, ...}
      POST /v1/chat/completions    - OpenAI-совместимый (stream игнорируется, ответ целиком)
      GET  /v1/models              - список моделей
      GET  /health                 - статус
      GET  /sessions               - какие ключи сессий заведены
      DELETE /sessions/{key}       - забыть сессию (и удалить её на сервере)

Запуск:
    python oc_service.py                 # 127.0.0.1:4097
    python oc_service.py --port 8080
    python oc_service.py --workdir C:\\work --model deepseek-v4.1-flash-free

Зависимости: только стандартная библиотека Python 3.9+.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

DEFAULT_PROVIDER = "opencode"
DEFAULT_MODEL = "deepseek-v4.1-flash-free"
DEFAULT_PORT = 4097
DEFAULT_OPENCODE_PORT = 4096
CONFIG_PATH = Path(
    os.environ.get("APPDATA", str(Path.home()))
) / "opencode-service" / "config.json"


# --------------------------------------------------------------------------- #
# Конфигурация
# --------------------------------------------------------------------------- #


def load_config() -> dict[str, Any]:
    cfg: dict[str, Any] = {
        "password": secrets.token_urlsafe(24),
        "opencode_port": DEFAULT_OPENCODE_PORT,
        "listen_host": "127.0.0.1",
        "listen_port": DEFAULT_PORT,
        "workdir": str(Path(__file__).resolve().parent),
        "provider": DEFAULT_PROVIDER,
        "model": DEFAULT_MODEL,
        "cli": None,
        "request_timeout": 300,
        "autostart_server": True,
    }
    if CONFIG_PATH.exists():
        try:
            cfg.update(json.loads(CONFIG_PATH.read_text(encoding="utf-8")))
        except Exception as exc:  # noqa: BLE001
            log(f"config: {CONFIG_PATH} не читается ({exc}), беру дефолты")
    return cfg


def save_config(cfg: dict[str, Any]) -> None:
    CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    CONFIG_PATH.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")


# --------------------------------------------------------------------------- #
# Логи
# --------------------------------------------------------------------------- #


def log(msg: str) -> None:
    try:
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001
        pass
    print(f"[oc-service] {msg}", file=sys.stderr, flush=True)


# --------------------------------------------------------------------------- #
# Поиск CLI и запуск сервера OpenCode
# --------------------------------------------------------------------------- #


def find_cli() -> str:
    roots = [
        Path(os.environ.get("APPDATA", "")) / "ai.opencode.desktop" / "cli",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "@opencode-aidesktop",
    ]
    for root in roots:
        if root.is_dir():
            found = sorted(root.rglob("opencode-cli.exe"), reverse=True)
            if found:
                return str(found[0])
    for name in ("opencode-cli", "opencode"):
        path = shutil.which(name)
        if path:
            return path
    raise FileNotFoundError("opencode-cli.exe не найден; укажи путь в конфиге (поле cli)")


def port_open(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((host, port)) == 0


class OpenCodeClient:
    """Тонкий клиент к /api/* с Basic-авторизацией."""

    def __init__(self, base_url: str, password: str, timeout: float = 300):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        token = base64.b64encode(f"opencode:{password}".encode()).decode()
        self.auth = f"Basic {token}"

    def request(self, method: str, path: str, body: Any | None = None, timeout: float | None = None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.base_url + path, data=data, method=method)
        req.add_header("Authorization", self.auth)
        req.add_header("Accept", "application/json")
        if data is not None:
            req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=timeout or self.timeout) as resp:
                raw = resp.read()
                return resp.status, json.loads(raw) if raw else None
        except urllib.error.HTTPError as exc:
            raw = exc.read().decode("utf-8", "replace")
            try:
                return exc.code, json.loads(raw) if raw else None
            except json.JSONDecodeError:
                return exc.code, raw

    def info(self, timeout: float = 3) -> dict | None:
        try:
            status, data = self.request("GET", "/api/info", timeout=timeout)
            return data if status == 200 else None
        except (urllib.error.URLError, OSError):
            return None

    def models(self) -> list[dict]:
        status, data = self.request("GET", "/api/model")
        if status != 200 or not isinstance(data, dict):
            raise RuntimeError(f"GET /api/model -> {status}: {data}")
        return data.get("data") or []


class ServerManager:
    def __init__(self, cfg: dict[str, Any]):
        self.cfg = cfg
        self.port = int(cfg["opencode_port"])
        self.url = f"http://127.0.0.1:{self.port}"
        self.client = OpenCodeClient(self.url, cfg["password"], timeout=int(cfg["request_timeout"]))
        self.proc: subprocess.Popen | None = None

    def ensure(self) -> None:
        info = self.client.info()
        if info:
            log(f"opencode server уже работает (pid {info.get('pid')}) на {self.url}")
            return
        if port_open("127.0.0.1", self.port):
            raise RuntimeError(
                f"порт {self.port} занят, но /api/info не отвечает с нашим паролем. "
                f"Останови чужой сервер или поменяй opencode_port в {CONFIG_PATH}"
            )
        if not self.cfg.get("autostart_server", True):
            raise RuntimeError("сервер не запущен, а autostart_server выключен")

        cli = self.cfg.get("cli") or find_cli()
        self.cfg["cli"] = cli
        log_file = Path(os.environ.get("TEMP", ".")) / "opencode-service.log"
        env = dict(os.environ)
        env["OPENCODE_PASSWORD"] = self.cfg["password"]
        cmd = [cli, "serve", "--hostname", "127.0.0.1", "--port", str(self.port)]
        log(f"запускаю: {' '.join(cmd)} (cwd={self.cfg['workdir']})")
        self.proc = subprocess.Popen(
            cmd,
            cwd=self.cfg["workdir"],
            env=env,
            stdout=open(log_file, "ab"),
            stderr=subprocess.STDOUT,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        deadline = time.time() + 40
        while time.time() < deadline:
            if self.proc.poll() is not None:
                raise RuntimeError(
                    f"opencode serve завершился с кодом {self.proc.returncode}; лог: {log_file}"
                )
            if self.client.info(timeout=1):
                log(f"opencode server готов на {self.url} (pid {self.proc.pid})")
                return
            time.sleep(0.4)
        raise RuntimeError(f"opencode serve не поднялся за 40с; лог: {log_file}")


# --------------------------------------------------------------------------- #
# Сессии и логика одного запроса
# --------------------------------------------------------------------------- #


class Service:
    def __init__(self, cfg: dict[str, Any], client: OpenCodeClient):
        self.cfg = cfg
        self.client = client
        self.provider = cfg.get("provider", DEFAULT_PROVIDER)
        self.default_model = cfg.get("model", DEFAULT_MODEL)
        self.timeout = int(cfg["request_timeout"])
        self.store_path = CONFIG_PATH.parent / "sessions.json"
        self._sessions: dict[str, str] = {}
        if self.store_path.exists():
            try:
                data = json.loads(self.store_path.read_text(encoding="utf-8"))
                self._sessions = {k: v for k, v in data.items() if isinstance(v, str)}
                log(f"загружено сессий: {len(self._sessions)}")
            except Exception as exc:  # noqa: BLE001
                log(f"sessions.json не читается: {exc}")
        self._locks: dict[str, threading.Lock] = {}
        self._guard = threading.Lock()

    # --- служебное ------------------------------------------------------- #

    def _persist(self) -> None:
        try:
            self.store_path.parent.mkdir(parents=True, exist_ok=True)
            self.store_path.write_text(
                json.dumps(self._sessions, indent=2, ensure_ascii=False), encoding="utf-8"
            )
        except OSError as exc:
            log(f"не удалось сохранить sessions.json: {exc}")

    def _lock(self, key: str) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def normalize_model(self, model: str | None) -> str:
        """Принимает и `deepseek-v4.1-flash-free`, и `opencode/deepseek-v4.1-flash-free`."""
        if not model or model == "default":
            return self.default_model
        prefix = f"{self.provider}/"
        return model[len(prefix):] if model.startswith(prefix) else model

    def model_ref(self, model: str | None) -> dict[str, str]:
        return {"providerID": self.provider, "id": self.normalize_model(model)}

    def available_models(self) -> list[str]:
        return [m["id"] for m in self.client.models()]

    def _new_session(self, model: str | None, title: str) -> str:
        status, data = self.client.request(
            "POST", "/api/session", {"model": self.model_ref(model), "title": title}
        )
        if status != 200 or not isinstance(data, dict):
            raise RuntimeError(f"создание сессии -> {status}: {data}")
        return data["data"]["id"]

    def create_session(self, key: str, model: str | None, title: str | None = None) -> str:
        sid = self._new_session(model, title or key)
        with self._guard:
            self._sessions[key] = sid
            self._persist()
        log(f"сессия '{key}' -> {sid}")
        return sid

    def session_for(self, key: str, model: str | None) -> str:
        with self._guard:
            sid = self._sessions.get(key)
        if not sid:
            return self.create_session(key, model)
        status, _ = self.client.request("GET", f"/api/session/{sid}", timeout=10)
        if status == 404:
            log(f"сессия '{key}' ({sid}) пропала, создаю новую")
            with self._guard:
                self._sessions.pop(key, None)
                self._persist()
            return self.create_session(key, model)
        return sid

    def list_sessions(self) -> dict[str, str]:
        with self._guard:
            return dict(self._sessions)

    def forget(self, key: str) -> bool:
        with self._guard:
            sid = self._sessions.pop(key, None)
            self._persist()
        if not sid:
            return False
        self.client.request("DELETE", f"/api/session/{sid}", timeout=10)
        return True

    # --- основной вызов -------------------------------------------------- #

    def _turn(self, sid: str, prompt: str, model: str | None, key: str | None) -> dict:
        status, data = self.client.request(
            "POST", f"/api/session/{sid}/prompt", {"text": prompt}
        )
        if status in (400, 409):
            # агент ещё работает: дождаться и повторить один раз
            self.client.request("POST", f"/api/experimental/session/{sid}/wait")
            status, data = self.client.request(
                "POST", f"/api/session/{sid}/prompt", {"text": prompt}
            )
        if status != 200:
            raise RuntimeError(f"prompt -> {status}: {data}")

        status, data = self.client.request(
            "POST", f"/api/experimental/session/{sid}/wait", timeout=self.timeout
        )
        if status != 204:
            raise RuntimeError(f"wait -> {status}: {data}")

        status, data = self.client.request(
            "GET", f"/api/session/{sid}/message?order=desc&limit=20"
        )
        if status != 200:
            raise RuntimeError(f"message list -> {status}: {data}")

        reply = ""
        usage: dict[str, Any] = {}
        finish = "stop"
        for msg in data.get("data", []):
            if msg.get("type") != "assistant":
                continue
            text = "".join(
                part.get("text", "")
                for part in msg.get("content", [])
                if part.get("type") == "text"
            )
            if not text:
                continue
            reply = text
            usage = {
                "prompt_tokens": int(msg.get("tokens", {}).get("input", 0)),
                "completion_tokens": int(msg.get("tokens", {}).get("output", 0)),
                "total_tokens": int(
                    msg.get("tokens", {}).get("input", 0)
                    + msg.get("tokens", {}).get("output", 0)
                ),
            }
            finish = msg.get("finish") or "stop"
            break

        if not reply:
            raise RuntimeError("модель вернула пустой ответ (см. /api/session/{id}/message)")

        result = {
            "text": reply,
            "session_id": sid,
            "model": f"{self.provider}/{self.normalize_model(model)}",
            "finish_reason": finish,
            "usage": usage,
        }
        if key:
            result["session"] = key
        return result

    def ask(self, prompt: str, key: str = "default", model: str | None = None) -> dict:
        """Многоходовой вызов: история живёт в opencode-сессии под ключом key."""
        if not prompt or not prompt.strip():
            raise ValueError("пустой prompt")
        with self._lock(key):
            sid = self.session_for(key, model)
            return self._turn(sid, prompt, model, key)

    def ask_once(self, prompt: str, model: str | None = None) -> dict:
        """Одноразовый вызов без сохранения истории — для клиентов, которые
        сами присылают всю переписку (OpenAI-совместимый режим)."""
        if not prompt or not prompt.strip():
            raise ValueError("пустой prompt")
        sid = self._new_session(model, "one-shot")
        try:
            return self._turn(sid, prompt, model, None)
        finally:
            self.client.request("DELETE", f"/api/session/{sid}", timeout=10)


# --------------------------------------------------------------------------- #
# HTTP-слой
# --------------------------------------------------------------------------- #


class Handler(BaseHTTPRequestHandler):
    server_version = "oc-service/1.0"
    protocol_version = "HTTP/1.1"
    service: Service

    # --- утилиты --------------------------------------------------------- #

    def _send(self, code: int, payload: Any) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if not length:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def log_message(self, fmt: str, *args: Any) -> None:  # тише в консоли
        log(f"http {self.address_string()} {fmt % args}")

    def _key(self, body: dict) -> str | None:
        return (
            self.headers.get("X-Session-Id")
            or body.get("user")
            or body.get("session")
        )

    @staticmethod
    def _flatten(messages: list) -> str:
        """Склеивает OpenAI-переписку в один промпт: history + system."""
        labels = {
            "system": "System",
            "developer": "System",
            "user": "User",
            "assistant": "Assistant",
            "tool": "Tool",
        }
        parts: list[str] = []
        for msg in messages:
            role = labels.get(str(msg.get("role")), str(msg.get("role")))
            content = msg.get("content")
            if isinstance(content, list):
                text = "".join(
                    part.get("text", "")
                    for part in content
                    if isinstance(part, dict) and part.get("type") == "text"
                )
            else:
                text = str(content or "")
            if text.strip():
                parts.append(f"{role}: {text}")
        parts.append("Assistant:")
        return "\n\n".join(parts)

    # --- маршруты -------------------------------------------------------- #

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Session-Id, Authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        path = urllib.parse.urlparse(self.path).path
        try:
            if path == "/health":
                info = self.service.client.info()
                return self._send(
                    200,
                    {
                        "ok": info is not None,
                        "opencode": info,
                        "model": f"{self.service.provider}/{self.service.default_model}",
                    },
                )
            if path == "/v1/models":
                return self._send(
                    200,
                    {
                        "object": "list",
                        "data": [
                            {
                                "id": m,
                                "object": "model",
                                "created": int(time.time()),
                                "owned_by": self.service.provider,
                            }
                            for m in self.service.available_models()
                        ],
                    },
                )
            if path == "/sessions":
                return self._send(200, {"sessions": self.service.list_sessions()})
            if path == "/":
                return self._send(
                    200,
                    {
                        "service": "oc-service",
                        "endpoints": [
                            "POST /ask",
                            "POST /v1/chat/completions",
                            "GET /v1/models",
                            "GET /health",
                            "GET /sessions",
                            "DELETE /sessions/{key}",
                        ],
                    },
                )
            return self._send(404, {"error": f"нет маршрута {path}"})
        except Exception as exc:  # noqa: BLE001
            log(f"GET {path} error: {exc}")
            return self._send(500, {"error": str(exc)})

    def do_DELETE(self) -> None:  # noqa: N802
        path = urllib.parse.urlparse(self.path).path
        if path.startswith("/sessions/"):
            key = urllib.parse.unquote(path[len("/sessions/"):])
            removed = self.service.forget(key)
            return self._send(200 if removed else 404, {"removed": removed, "session": key})
        return self._send(404, {"error": f"нет маршрута {path}"})

    def do_POST(self) -> None:  # noqa: N802
        path = urllib.parse.urlparse(self.path).path
        try:
            body = self._read_json()
        except Exception as exc:  # noqa: BLE001
            return self._send(400, {"error": f"невалидный JSON: {exc}"})

        try:
            if path == "/ask":
                result = self.service.ask(
                    prompt=str(body.get("prompt", "")),
                    key=self._key(body) or "default",
                    model=body.get("model"),
                )
                return self._send(200, result)

            if path == "/v1/chat/completions":
                return self._chat_completions(body)

            return self._send(404, {"error": f"нет маршрута {path}"})
        except ValueError as exc:
            return self._send(400, {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001
            log(f"POST {path} error: {exc}")
            return self._send(502, {"error": str(exc)})

    # --- OpenAI-совместимость -------------------------------------------- #

    def _chat_completions(self, body: dict) -> None:
        messages = body.get("messages") or []
        prompt = ""
        for msg in reversed(messages):
            if msg.get("role") == "user":
                content = msg.get("content")
                if isinstance(content, list):
                    prompt = "".join(
                        part.get("text", "")
                        for part in content
                        if isinstance(part, dict) and part.get("type") == "text"
                    )
                else:
                    prompt = str(content or "")
                break
        if not prompt:
            return self._send(400, {"error": "нет user-сообщения"})

        key = self._key(body)
        if key:
            # явный ключ сессии: история хранится на сервере, шлём только реплику
            result = self.service.ask(prompt=prompt, key=key, model=body.get("model"))
        else:
            # обычный OpenAI-клиент присылает всю переписку — переносим её целиком
            result = self.service.ask_once(prompt=self._flatten(messages), model=body.get("model"))

        model_id = result["model"]
        created = int(time.time())
        completion_id = f"chatcmpl-{secrets.token_hex(8)}"

        if body.get("stream"):
            chunks = [
                {
                    "id": completion_id,
                    "object": "chat.completion.chunk",
                    "created": created,
                    "model": model_id,
                    "choices": [{"index": 0, "delta": {"role": "assistant", "content": ""}, "finish_reason": None}],
                }
            ]
            text = result["text"]
            step = 120
            for i in range(0, len(text), step):
                chunks.append(
                    {
                        "id": completion_id,
                        "object": "chat.completion.chunk",
                        "created": created,
                        "model": model_id,
                        "choices": [{"index": 0, "delta": {"content": text[i:i + step]}, "finish_reason": None}],
                    }
                )
            chunks.append(
                {
                    "id": completion_id,
                    "object": "chat.completion.chunk",
                    "created": created,
                    "model": model_id,
                    "choices": [{"index": 0, "delta": {}, "finish_reason": result["finish_reason"]}],
                    "usage": result["usage"],
                }
            )
            payload = "".join(f"data: {json.dumps(c, ensure_ascii=False)}\n\n" for c in chunks)
            payload += "data: [DONE]\n\n"
            raw = payload.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(raw)
            return

        self._send(
            200,
            {
                "id": completion_id,
                "object": "chat.completion",
                "created": created,
                "model": model_id,
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": result["text"]},
                        "finish_reason": result["finish_reason"],
                    }
                ],
                "usage": result["usage"],
                "session_id": result["session_id"],
            },
        )


# --------------------------------------------------------------------------- #
# main
# --------------------------------------------------------------------------- #


def main() -> int:
    cfg = load_config()

    parser = argparse.ArgumentParser(description="HTTP-обёртка над opencode serve")
    parser.add_argument("--port", type=int, default=cfg["listen_port"])
    parser.add_argument("--host", default=cfg["listen_host"])
    parser.add_argument("--opencode-port", type=int, default=cfg["opencode_port"])
    parser.add_argument("--workdir", default=cfg["workdir"])
    parser.add_argument("--model", default=cfg["model"])
    parser.add_argument("--provider", default=cfg["provider"])
    parser.add_argument("--password", default=cfg["password"], help="пароль opencode-сервера")
    parser.add_argument("--no-autostart", action="store_true")
    parser.add_argument("--print-config", action="store_true")
    parser.add_argument("--forget-sessions", action="store_true", help="не хранить сессии между рестартами")
    args = parser.parse_args()

    cfg.update(
        {
            "listen_port": args.port,
            "listen_host": args.host,
            "opencode_port": args.opencode_port,
            "workdir": os.path.abspath(args.workdir),
            "model": args.model,
            "provider": args.provider,
            "password": args.password,
            "autostart_server": not args.no_autostart,
        }
    )
    save_config(cfg)

    if args.print_config:
        safe = dict(cfg)
        safe["password"] = "***"
        print(json.dumps(safe, indent=2, ensure_ascii=False))
        return 0

    manager = ServerManager(cfg)
    manager.ensure()

    if args.forget_sessions:
        (CONFIG_PATH.parent / "sessions.json").unlink(missing_ok=True)

    service = Service(cfg, manager.client)
    models: list[str] = []
    deadline = time.time() + 15
    while True:
        try:
            models = service.available_models()
        except Exception as exc:  # noqa: BLE001
            log(f"каталог моделей пока недоступен: {exc}")
        if models or time.time() > deadline:
            break
        time.sleep(0.5)
    target = cfg["model"]
    if target not in models:
        log(f"ВНИМАНИЕ: модели {target!r} нет в списке. Доступно: {models}")
    else:
        log(f"модель: {cfg['provider']}/{target}")

    Handler.service = service
    httpd = ThreadingHTTPServer((cfg["listen_host"], int(cfg["listen_port"])), Handler)
    log(f"слушаю http://{cfg['listen_host']}:{cfg['listen_port']}  (Ctrl+C — стоп)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        log("остановлен")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        log(f"фатально: {exc}")
        raise SystemExit(1)
