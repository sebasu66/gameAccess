"""Starting a game process: argument parsing, executable checks, UAC elevation and error-dialog detection."""
from __future__ import annotations
import ctypes
import shlex
import subprocess
import sys
from pathlib import Path
from game_download_manager.ui_text import ui


def parse_arguments(value):
    if "\n" in value or "\r" in value or "\x00" in value:
        raise ValueError(ui("lxArgsNewline"))
    if sys.platform != "win32":
        return shlex.split(value)
    from ctypes import wintypes
    shell = ctypes.WinDLL("shell32", use_last_error=True)
    shell.CommandLineToArgvW.argtypes = [wintypes.LPCWSTR, ctypes.POINTER(ctypes.c_int)]
    shell.CommandLineToArgvW.restype = ctypes.POINTER(wintypes.LPWSTR)
    count = ctypes.c_int()
    argv = shell.CommandLineToArgvW('game.exe ' + value, ctypes.byref(count))
    if not argv:
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return [argv[i] for i in range(1, count.value)]
    finally:
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.LocalFree.argtypes = [ctypes.c_void_p]
        kernel.LocalFree.restype = ctypes.c_void_p
        kernel.LocalFree(argv)


def short_path(path) -> str:
    """The path Windows can always open: a game's .exe (or the folder it runs in) past ~240 characters fails to start
    (the working folder cannot be longer than 260), so a long one is passed in its 8.3 short form ("SEKIRO~1").
    Short or non-Windows paths, or volumes without short names, come back unchanged."""
    text = str(path)
    if sys.platform != "win32" or len(text) < 240:
        return text
    try:
        from ctypes import wintypes
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.GetShortPathNameW.argtypes = [wintypes.LPCWSTR, wintypes.LPWSTR, wintypes.DWORD]
        kernel.GetShortPathNameW.restype = wintypes.DWORD
        size = kernel.GetShortPathNameW("\\\\?\\" + text, None, 0)
        if not size:
            return text
        buffer = ctypes.create_unicode_buffer(size)
        if not kernel.GetShortPathNameW("\\\\?\\" + text, buffer, size):
            return text
        short = buffer.value.removeprefix("\\\\?\\")
        return short if len(short) < len(text) else text
    except OSError:
        return text


def checked_executable(folder, value):
    candidate = folder / value
    target = candidate.resolve()
    if not target.is_relative_to(folder.resolve()) or not target.is_file() or target.suffix.lower() != ".exe":
        raise ValueError(ui("lxPickExe"))
    if candidate.is_symlink() or any(p.is_symlink() or (hasattr(p, "is_junction") and p.is_junction())
                                     for p in [candidate, *candidate.parents] if p != folder.parent):
        raise ValueError(ui("lxExeInLink"))
    return target


def launch_as_administrator(executable, arguments, working_dir):
    """Use Windows UAC; cancellation is reported, never retried as a different exe."""
    if sys.platform != "win32":
        raise ValueError(ui("lxAdminWindowsOnly"))
    from ctypes import wintypes
    class ShellExecuteInfo(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.DWORD), ("fMask", wintypes.ULONG), ("hwnd", wintypes.HWND),
                    ("lpVerb", wintypes.LPCWSTR), ("lpFile", wintypes.LPCWSTR),
                    ("lpParameters", wintypes.LPCWSTR), ("lpDirectory", wintypes.LPCWSTR),
                    ("nShow", ctypes.c_int), ("hInstApp", wintypes.HINSTANCE),
                    ("lpIDList", ctypes.c_void_p), ("lpClass", wintypes.LPCWSTR),
                    ("hkeyClass", wintypes.HKEY), ("dwHotKey", wintypes.DWORD),
                    ("hIcon", wintypes.HANDLE), ("hProcess", wintypes.HANDLE)]
    shell = ctypes.WinDLL("shell32", use_last_error=True)
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    shell.ShellExecuteExW.argtypes = [ctypes.POINTER(ShellExecuteInfo)]
    shell.ShellExecuteExW.restype = wintypes.BOOL
    kernel.GetProcessId.argtypes = [wintypes.HANDLE]
    kernel.GetProcessId.restype = wintypes.DWORD
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel.CloseHandle.restype = wintypes.BOOL
    info = ShellExecuteInfo()
    info.cbSize, info.fMask = ctypes.sizeof(info), 0x40 | 0x100
    info.lpVerb, info.lpFile = "runas", short_path(executable)
    info.lpParameters, info.lpDirectory, info.nShow = subprocess.list2cmdline(arguments), short_path(working_dir), 1
    if not shell.ShellExecuteExW(ctypes.byref(info)):
        error = ctypes.get_last_error()
        if error == 1223:
            raise ValueError(ui("lxAdminCancelled"))
        raise ctypes.WinError(error)
    pid = kernel.GetProcessId(info.hProcess) if info.hProcess else None
    if info.hProcess:
        kernel.CloseHandle(info.hProcess)
    return pid


# A game's own launcher is also a dialog window: by its title, or by having something to choose.
ERROR_TITLES = ("error", "exception", "fail", "fatal", "missing", "message")
LAUNCHER_TITLES = ("launcher", "lanzador", "configuration", "configuración", "setup", "settings")
CHOICE_CONTROLS = ("combobox", "comboboxex32", "listbox", "syslistview32", "systreeview32", "systabcontrol32", "msctls_trackbar32")


def _has_choices(hwnd) -> bool:
    """Whether a dialog offers options (lists, tabs, check boxes, or the several buttons of a task dialog): an error
    box only has its text and the buttons to close it."""
    from ctypes import wintypes
    user32 = ctypes.windll.user32
    controls: list[tuple[str, int]] = []

    def collect(child, _):
        if user32.IsWindowVisible(child):
            name = ctypes.create_unicode_buffer(256)
            user32.GetClassNameW(child, name, 256)
            controls.append((name.value.lower(), user32.GetWindowLongW(child, -16) & 0xF))  # GWL_STYLE, button type
        return True

    callback = ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)(collect)
    user32.EnumChildWindows(wintypes.HWND(hwnd), callback, 0)
    if any(name in CHOICE_CONTROLS or (name == "button" and kind in (2, 3, 4, 5, 6, 9)) for name, kind in controls):
        return True
    # DirectUIHWND is a task dialog, where each option is one more button.
    return any(name == "directuihwnd" for name, _ in controls) and sum(name == "button" for name, _ in controls) >= 3


def check_error_dialog(pid: int) -> tuple[bool, str]:
    if sys.platform != "win32":
        return False, ""
    
    import ctypes
    from ctypes import wintypes
    
    user32 = ctypes.windll.user32
    error_found = False
    reason = ""
    
    def enum_windows_proc(hwnd, lParam):
        nonlocal error_found, reason
        win_pid = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(win_pid))
        if win_pid.value == pid:
            if user32.IsWindowVisible(hwnd):
                length = user32.GetWindowTextLengthW(hwnd)
                buff = ctypes.create_unicode_buffer(length + 1)
                user32.GetWindowTextW(hwnd, buff, length + 1)
                title = buff.value.lower()
                
                class_buff = ctypes.create_unicode_buffer(256)
                user32.GetClassNameW(hwnd, class_buff, 256)
                class_name = class_buff.value
                
                # Check for standard dialog box or error keywords in title
                if any(k in title for k in ERROR_TITLES) or (
                        class_name == "#32770" and not any(k in title for k in LAUNCHER_TITLES) and not _has_choices(hwnd)):
                    error_found = True
                    reason = f"Class '{class_name}', Title '{buff.value}'"
                    return False # stop enum
        return True
        
    EnumWindowsProc = ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)
    user32.EnumWindows(EnumWindowsProc(enum_windows_proc), 0)
    return error_found, reason
