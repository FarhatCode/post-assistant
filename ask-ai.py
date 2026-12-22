#!/usr/bin/env python3
"""ask-ai.py - вызов opencode/deepseek-v4.1-flash-free из скрипта.

Использует локальный CLI OpenCode (он представляется клиентом, поэтому
бесплатный тариф Zen проходит). Прямой HTTP-запрос к opencode.ai/zen/v1
вернёт 403 FreeTierError.

CLI:
    python ask-ai.py "Объясни, что делает git rebase"
    python ask-ai.py --json "Суммаризируй: ..." > out.json
    python ask-ai.py --session ses_abc123 "А теперь покороче"

Как библиотека:
    from ask_ai import ask
    r = ask("Привет")
    print(r["text"])
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

MODEL = "opencode/deepseek-v4.1-flash-free"
DEFAULT_TIMEOUT = 300


def find_cli() -> str:
    """Ищем opencode-cli.exe: сначала в десктоп-приложении, потом в PATH."""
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

    raise FileNotFoundError(
        "opencode-cli.exe не найден. Установи OpenCode или передай --cli <путь>."
    )


def ask(
    prompt: str,
    model: str = MODEL,
    session: str | None = None,
    timeout: int = DEFAULT_TIMEOUT,
    cli: str | None = None,
) -> dict:
    """Отправляет prompt модели и возвращает {text, session_id, exit_code, errors}."""
    cli = cli or find_cli()
    cmd = [cli, "run", "--model", model, "--format", "json", "--auto"]
    if session:
        cmd += ["-s", session]
    else:
        cmd += ["--archived"]  # не засорять список сессий
    cmd.append(prompt)

    proc = subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )

    text_parts: list[str] = []
    errors: list[str] = []
    sid = None

    for line in proc.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            errors.append(line)
            continue

        sid = event.get("sessionID") or sid
        if event.get("type") == "text":
            part = event.get("part") or {}
            if part.get("text"):
                text_parts.append(part["text"])
        elif event.get("type") == "error":
            errors.append(json.dumps(event, ensure_ascii=False))

    if proc.returncode != 0 and proc.stderr.strip():
        errors.append(proc.stderr.strip())

    return {
        "text": "".join(text_parts),
        "session_id": sid,
        "exit_code": proc.returncode,
        "errors": errors,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Ask free OpenCode model from a script")
    parser.add_argument("prompt", nargs="+", help="текст запроса")
    parser.add_argument("--model", default=MODEL)
    parser.add_argument("--session", help="ID сессии для продолжения диалога")
    parser.add_argument("--timeout", type=int, default=DEFAULT_TIMEOUT)
    parser.add_argument("--cli", help="путь к opencode-cli.exe")
    parser.add_argument("--json", action="store_true", help="вывести весь результат как JSON")
    args = parser.parse_args()

    result = ask(
        " ".join(args.prompt),
        model=args.model,
        session=args.session,
        timeout=args.timeout,
        cli=args.cli,
    )

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    elif result["text"]:
        print(result["text"])
    else:
        for err in result["errors"]:
            print(err, file=sys.stderr)

    return result["exit_code"]


if __name__ == "__main__":
    raise SystemExit(main())
