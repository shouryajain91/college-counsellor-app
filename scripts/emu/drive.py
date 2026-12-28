# Drives the installed app on an Android emulator to the onboarding name step, opens the keyboard, types, and saves
# screenshots plus where the WebView and the text box sit (28 Dec 2026: "I can't see what I am typing").
import os, re, subprocess, sys, time, json
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def adb(*a, binary=False):
    r = subprocess.run(["adb", *a], capture_output=True)
    return r.stdout if binary else r.stdout.decode(errors="replace")
def shot(name):
    open(f"{out}/{name}.png", "wb").write(adb("exec-out", "screencap", "-p", binary=True))
def dump():
    for _ in range(3):
        x = adb("exec-out", "uiautomator", "dump", "/dev/tty")
        if "<hierarchy" in x: return x
        time.sleep(1)
    return ""
NODE = re.compile(r'<node [^>]*?text="([^"]*)"[^>]*?class="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"')
def nodes():
    return [dict(text=m[0], cls=m[1], desc=m[2], b=list(map(int, m[3:7]))) for m in NODE.findall(dump())]
def find(pred, wait=60):
    end = time.time() + wait
    while time.time() < end:
        for n in nodes():
            if pred(n): return n
        time.sleep(2)
    return None
def tap(n):
    x0, y0, x1, y1 = n["b"]; adb("shell", "input", "tap", str((x0 + x1) // 2), str((y0 + y1) // 2))
notes = {}
adb("shell", "settings", "put", "secure", "show_ime_with_hard_keyboard", "1")
adb("shell", "monkey", "-p", "in.collegecounsellor.app", "-c", "android.intent.category.LAUNCHER", "1")
time.sleep(20)
for _ in range(3):  # a slow emulator can show "isn't responding" for the launcher: wait it out
    w = find(lambda n: n["text"] in ("Wait", "Close app") and "android" in n["cls"].lower(), 3)
    if w: tap(w); time.sleep(3)
start = find(lambda n: re.search(r"Get started", n["text"] + n["desc"]), 120)
shot("1-welcome")
notes["welcome_found"] = bool(start)
if start:
    tap(start); time.sleep(3)
    box = find(lambda n: n["cls"] == "android.widget.EditText", 30)
    shot("2-name-step")
    notes["box_before"] = box and box["b"]
    if box:
        notes["dbg0"] = [n["text"] for n in nodes() if "kbdbg" in n["text"]]
        tap(box); time.sleep(4)
        shot("3-keyboard-open")
        adb("shell", "input", "text", "Test")
        time.sleep(2)
        shot("4-typed")
        time.sleep(3)
        shot("5-later")
        notes["note"] = [n["text"] for n in nodes() if "install the new app" in n["text"].lower()]
        notes["dbg"] = [n["text"] for n in nodes() if "kbdbg" in n["text"]]
        ns = nodes()
        notes["webview"] = [n["b"] for n in ns if n["cls"] == "android.webkit.WebView"]
        notes["box_after"] = [n["b"] for n in ns if n["cls"] == "android.widget.EditText"]
        notes["ime"] = [l.strip() for l in adb("shell", "dumpsys", "input_method").splitlines() if "mInputShown" in l or "mImeWindowVis" in l][:3]
        notes["screen"] = adb("shell", "wm", "size").strip()
json.dump(notes, open(f"{out}/notes.json", "w"), indent=1)
print(json.dumps(notes, indent=1))
