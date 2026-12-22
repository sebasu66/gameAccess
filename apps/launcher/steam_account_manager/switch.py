"""Signs Steam in to the account that owns a game, then runs it.

Only the accounts Steam already remembers. Every time, Game Access signs out (closes Steam), marks the owner as the
auto-login account (`AutoLoginUser` under `HKCU\\Software\\Valve\\Steam` and the flags in `config/loginusers.vdf`,
which newer Steam clients follow) and starts Steam, which signs in with the token it saved when "Remember me" was
ticked. No password is read, stored or typed. When Steam needs the password or a Steam Guard code anyway, its own
login window opens with the account already chosen and the switch waits for the user to finish there."""
from __future__ import annotations
import os
import re
import subprocess
import time
from pathlib import Path
from .client import STEAM_ID64_BASE

STEAM_KEY = r"Software\Valve\Steam"
LOGIN_TIMEOUT = 180.0
SHUTDOWN_TIMEOUT = 40.0
GUIDE_MARK = "gameaccess-guide-focus.off"  # steam_guide.rs: the player gave the Xbox button to Game Access.
GUIDE_LINE = '\t"Controller_CheckGuideButton"\t\t"0"\n'


def _start_flags() -> list[str]:
    """In a child's account (kid mode, kid_mode.rs sets GAMEACCESS_STEAM_SILENT) Steam starts minimised: after signing in
    it must not open its library, where any game could be started."""
    return ["-silent"] if os.environ.get("GAMEACCESS_STEAM_SILENT") == "1" else []


def _flags() -> int:
    return getattr(subprocess, "CREATE_NO_WINDOW", 0)


def active_account_id() -> int:
    """The account Steam is signed in to now (32-bit id), 0 when Steam is closed or signed out."""
    if os.name != "nt":
        return 0
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, STEAM_KEY + r"\ActiveProcess") as key:
            return int(winreg.QueryValueEx(key, "ActiveUser")[0] or 0)
    except (ImportError, OSError, ValueError):
        return 0


def active_id64() -> str:
    account = active_account_id()
    return str(account + STEAM_ID64_BASE) if account else ""


def steam_running() -> bool:
    if os.name != "nt":
        return False
    # Bytes, not text: tasklist answers in the console code page ("INFORMACIÓN" in cp850), which is not UTF-8.
    out = subprocess.run(["tasklist", "/FI", "IMAGENAME eq steam.exe", "/NH"], capture_output=True,
                         check=False, creationflags=_flags()).stdout or b""
    return b"steam.exe" in out.lower()


def choose_login_user(text: str, account_name: str) -> str:
    """loginusers.vdf with `account_name` as the only account Steam signs in to on start; nothing else changes."""
    lines = text.splitlines(keepends=True)
    newline = "\r\n" if "\r\n" in text else "\n"
    out, block = [], None
    for line in lines:
        mark = line.strip()
        if block is None:
            out.append(line)
            if mark == "{" and len(out) > 1 and out[-2].strip().strip('"').isdigit():
                block = []
        elif mark != "}":
            block.append(line)
        else:
            out.extend(_login_block(block, account_name, newline))
            out.append(line)
            block = None
    return "".join(out + (block or []))


def _login_block(block: list[str], account_name: str, newline: str) -> list[str]:
    pairs = [re.match(r'(\s*)"([^"]+)"(\s+)"(.*)"\s*$', line) for line in block]
    target = any(p and p[2].lower() == "accountname" and p[4].lower() == account_name.lower() for p in pairs)
    result, seen = [], False
    for line, pair in zip(block, pairs):
        key = pair[2].lower() if pair else ""
        if key in ("autologin", "allowautologin", "mostrecent"):
            seen = seen or key != "mostrecent"
            line = f'{pair[1]}"{pair[2]}"{pair[3]}"{int(target)}"{newline}'
        result.append(line)
    if target and not seen and pairs and pairs[0]:
        result.append(f'{pairs[0][1]}"AutoLogin"{pairs[0][3]}"1"{newline}')
    return result


def forget_active() -> None:
    """Steam can leave the last account written after it closes; cleared so the wait only sees a new sign-in."""
    if os.name != "nt":
        return
    import winreg
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, STEAM_KEY + r"\ActiveProcess", 0, winreg.KEY_SET_VALUE) as key:
            winreg.SetValueEx(key, "ActiveUser", 0, winreg.REG_DWORD, 0)
    except OSError:
        pass


def set_auto_login(account_name: str, steam_root: Path) -> None:
    import winreg
    path = Path(steam_root) / "config" / "loginusers.vdf"
    if path.is_file():
        with open(path, encoding="utf-8", errors="surrogateescape", newline="") as handle:
            text = handle.read()
        temporary = path.with_suffix(".vdf.gameaccess-tmp")
        with open(temporary, "w", encoding="utf-8", errors="surrogateescape", newline="") as handle:
            handle.write(choose_login_user(text, account_name))
        temporary.replace(path)
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, STEAM_KEY, 0, winreg.KEY_SET_VALUE) as key:
        winreg.SetValueEx(key, "AutoLoginUser", 0, winreg.REG_SZ, account_name)
        winreg.SetValueEx(key, "RememberPassword", 0, winreg.REG_DWORD, 1)


def _wait(condition, timeout: float, step: float = 0.5, sleep=time.sleep, clock=time.monotonic) -> bool:
    deadline = clock() + timeout
    while clock() < deadline:
        if condition():
            return True
        sleep(step)
    return condition()


def guide_focus_off(text: str) -> str | None:
    """localconfig.vdf with Steam's Guide setting off (steam_guide.rs); None when it already is or is another file."""
    if not text.lstrip().startswith('"UserLocalConfigStore"'):
        return None
    lines = text.splitlines(keepends=True)
    for index, line in enumerate(lines):
        if line.startswith('\t"Controller_CheckGuideButton"'):
            if line.rstrip().endswith('"0"'):
                return None
            lines[index] = GUIDE_LINE
            return "".join(lines)
    close = text.rfind("}")
    return None if close < 0 else text[:close] + GUIDE_LINE + text[close:]


def release_guide(steam_root: Path) -> int:
    """With Steam closed, after the player chose it: the same setting in every account, so a switch never brings Steam's
    Big Picture back. Each account changed is added to the mark, which is what "restore" goes through."""
    mark = Path(steam_root) / "config" / GUIDE_MARK
    if not mark.is_file():
        return 0
    known = [line for line in mark.read_text(encoding="utf-8").splitlines() if line]
    changed = 0
    for path in (Path(steam_root) / "userdata").glob("*/config/localconfig.vdf"):
        try:
            next_text = guide_focus_off(path.read_text(encoding="utf-8"))
            if next_text is None:
                continue
            temporary = path.with_suffix(".vdf.gameaccess-tmp")
            temporary.write_text(next_text, encoding="utf-8", newline="")
            temporary.replace(path)
        except (OSError, UnicodeError):
            continue
        changed += 1
        if path.parent.parent.name not in known:
            known.append(path.parent.parent.name)
    if changed:
        mark.write_text("\n".join(known), encoding="utf-8")
    return changed


class SteamSwitcher:
    """The steps are injectable so the order (close, choose account, start, wait) is tested without a real Steam."""

    def __init__(self, steam_exe: Path, logger, active=active_account_id, running=steam_running, auto_login=None,
                 start=None, sleep=time.sleep, clock=time.monotonic, release=release_guide, forget=forget_active):
        self.steam_exe = Path(steam_exe)
        self.log = logger
        self.active, self.running, self.forget = active, running, forget
        self.auto_login = auto_login or (lambda name: set_auto_login(name, self.steam_exe.parent))
        self.start = start or (lambda *args: subprocess.Popen([str(self.steam_exe), *args], close_fds=True, creationflags=_flags()))
        self.sleep, self.clock, self.release = sleep, clock, release

    def close(self, too_slow: str = "Steam no se cerró a tiempo. Cerralo y volvé a intentar.") -> bool:
        """Close Steam when it is running (and wait for it); True when it had to be closed."""
        if not self.running():
            return False
        self.start("-shutdown")
        if not _wait(lambda: not self.running(), SHUTDOWN_TIMEOUT, sleep=self.sleep, clock=self.clock):
            raise RuntimeError(too_slow)
        return True

    def ensure_account(self, account_id: int, account_name: str, login_timeout: float = LOGIN_TIMEOUT) -> dict:
        """Signs Steam out and in to `account_id`, also when it looks already signed in: what Steam reports as active
        can be left over from a session that is closed."""
        self.log.info("Steam: signing out, then in to %s", account_name)
        self.close("Steam no se cerró a tiempo para cambiar de cuenta. Cerralo y volvé a intentar.")
        self.release(self.steam_exe.parent)
        self.auto_login(account_name)
        self.forget()
        self.start(*_start_flags())
        if not _wait(lambda: self.active() == account_id, login_timeout, step=1.0, sleep=self.sleep, clock=self.clock):
            raise RuntimeError(f"Steam no inició sesión con {account_name}. Si te pidió la contraseña, ingresala en Steam y volvé a jugar.")
        self.log.info("Steam: signed in as %s", account_name)
        return {"switched": True, "account": account_name}
