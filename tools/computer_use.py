"""
Computer Use (Fase 6.5) — controle real de mouse/teclado/tela.
SEGURANÇA: requer token de autorização + emergency stop file. Ações restritas.
Uso: python computer_use.py <op> [args] --token <tok>
ops: screen <out> | move <x> <y> | click <x> <y> | type <text> | key <key> | info
"""
import sys
import json
import os
import time

EMERGENCY_FILE = os.path.join(os.environ.get("TEMP", "/tmp"), "WALKER_EMERGENCY_STOP")


def emergency_active():
    return os.path.exists(EMERGENCY_FILE)


def check(token):
    expected = os.environ.get("WALKER_COMPUTER_USE_TOKEN", "")
    if not expected or token != expected:
        return False, "token de autorização ausente/inválido"
    if emergency_active():
        return False, "EMERGENCY STOP ativo — ação bloqueada"
    return True, "ok"


def op_screen(out):
    import pyautogui
    img = pyautogui.screenshot()
    img.save(out)
    return {"op": "screen", "ok": True, "out": out, "size": list(img.size)}


def op_move(x, y):
    import pyautogui
    pyautogui.moveTo(int(x), int(y), duration=0.2)
    return {"op": "move", "ok": True, "x": int(x), "y": int(y)}


def op_click(x, y):
    import pyautogui
    pyautogui.click(int(x), int(y))
    return {"op": "click", "ok": True, "x": int(x), "y": int(y)}


def op_type(text):
    import pyautogui
    pyautogui.typewrite(str(text), interval=0.02)
    return {"op": "type", "ok": True, "len": len(str(text))}


def op_key(key):
    import pyautogui
    pyautogui.press(str(key))
    return {"op": "key", "ok": True, "key": str(key)}


def op_info():
    import pyautogui
    return {"op": "info", "ok": True, "screen": list(pyautogui.size()),
            "mouse": list(pyautogui.position()), "emergency": emergency_active()}


OPS = {"screen": op_screen, "move": op_move, "click": op_click,
       "type": op_type, "key": op_key, "info": op_info}


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in OPS:
        print(json.dumps({"ok": False, "error": "op invalida", "ops": list(OPS.keys())})); sys.exit(2)
    token = ""
    if "--token" in sys.argv:
        token = sys.argv[sys.argv.index("--token") + 1]
    ok, reason = check(token)
    if not ok:
        print(json.dumps({"ok": False, "reason": reason})); sys.exit(3)
    op = sys.argv[1]
    a = [x for x in sys.argv[2:] if x != "--token" and not x.isdigit() or True]
    # extrai posicional (remove --token e seu valor)
    pos = []
    skip = False
    for i, x in enumerate(sys.argv[2:]):
        if skip: skip = False; continue
        if x == "--token": skip = True; continue
        pos.append(x)
    try:
        if op == "info":
            res = op_info()
        elif op == "screen":
            res = op_screen(pos[0])
        elif op == "move":
            res = op_move(pos[0], pos[1])
        elif op == "click":
            res = op_click(pos[0], pos[1])
        elif op == "type":
            res = op_type(pos[0])
        elif op == "key":
            res = op_key(pos[0])
        res["ok"] = True
        print(json.dumps(res))
    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)})); sys.exit(1)


if __name__ == "__main__":
    main()