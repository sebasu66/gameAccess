"""Utilidades de edición en UTF-8 (PowerShell 5 rompe acentos).

  python fix_text.py mojibake <archivo>...          repara texto UTF-8 leído como cp1252 y quita el BOM
  python fix_text.py replace <archivo> <json>       aplica [[viejo, nuevo], ...] (cada viejo debe aparecer 1 vez)
"""
import json
import sys
from pathlib import Path


def mojibake(paths):
    for p in map(Path, paths):
        text = p.read_bytes().decode("utf-8-sig")
        try:
            fixed = text.encode("cp1252").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            # Algunos caracteres no pasan por cp1252: reparar trozo a trozo.
            out, buf = [], []
            for ch in text:
                try:
                    buf.append(ch.encode("cp1252"))
                except UnicodeEncodeError:
                    out.append(b"".join(buf).decode("utf-8", errors="strict") if buf else "")
                    buf = []
                    out.append(ch)
            out.append(b"".join(buf).decode("utf-8") if buf else "")
            fixed = "".join(out)
        p.write_bytes(fixed.encode("utf-8"))
        print("fixed", p)


def replace(path, spec):
    p = Path(path)
    text = p.read_bytes().decode("utf-8")
    crlf = "\r\n" in text
    text = text.replace("\r\n", "\n")
    for old, new in json.loads(Path(spec).read_text(encoding="utf-8")):
        n = text.count(old)
        if n != 1:
            sys.exit(f"{p.name}: '{old[:60]}' aparece {n} veces")
        text = text.replace(old, new)
    if crlf:
        text = text.replace("\n", "\r\n")
    p.write_bytes(text.encode("utf-8"))
    print("replaced", p)


if __name__ == "__main__":
    if sys.argv[1] == "mojibake":
        mojibake(sys.argv[2:])
    else:
        replace(sys.argv[2], sys.argv[3])
