"""
Multimodal document/audio processing (Fase 6.0).
Operações reais: ler PDF (pypdf), ler planilha (openpyxl), ler texto,
inverter áudio WAV (wave). STT/TTS são modulares (dependem de lib/hardware).
Uso: python multimodal.py <op> <input> [args]
"""
import sys
import json
import wave


def read_pdf(path):
    from pypdf import PdfReader
    reader = PdfReader(path)
    text = []
    for page in reader.pages:
        text.append(page.extract_text() or "")
    return {"op": "read_pdf", "pages": len(reader.pages), "text": "\n".join(text)}


def read_xlsx(path):
    from openpyxl import load_workbook
    wb = load_workbook(path, read_only=True, data_only=True)
    out = {}
    for ws in wb.worksheets:
        rows = []
        for i, row in enumerate(ws.iter_rows(values_only=True)):
            rows.append([str(c) if c is not None else "" for c in row])
            if i > 100:
                break
        out[ws.title] = rows
    return {"op": "read_xlsx", "sheets": out}


def read_text(path):
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        return {"op": "read_text", "text": f.read(200000)}


def wav_info(path):
    with wave.open(path, "rb") as w:
        return {
            "op": "wav_info", "channels": w.getnchannels(),
            "framerate": w.getframerate(), "frames": w.getnframes(),
            "duration_sec": round(w.getnframes() / w.getframerate(), 3)
        }


def transcribe_stub(path):
    # STT real requer lib (whisper/vosk) + modelo; retorna stub honesto.
    return {"op": "transcribe", "ok": False,
            "reason": "STT local requer whisper/vosk + modelo (não instalado)."}


def tts_speak(text, out=None):
    # TTS real offline via pyttsx3 (SAPI5 no Windows). Sem download de modelo.
    try:
        import pyttsx3
        engine = pyttsx3.init()
        voices = engine.getProperty("voices")
        if out:
            engine.save_to_file(text, out)
            engine.runAndWait()
            return {"op": "tts", "ok": True, "engine": "pyttsx3",
                    "voices": len(voices), "out": out}
        engine.say(text)
        engine.runAndWait()
        return {"op": "tts", "ok": True, "engine": "pyttsx3", "voices": len(voices), "played": True}
    except Exception as e:
        return {"op": "tts", "ok": False, "reason": str(e)}


OPS = {"read_pdf": read_pdf, "read_xlsx": read_xlsx, "read_text": read_text,
       "wav_info": wav_info, "transcribe": transcribe_stub, "tts": tts_speak}


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in OPS:
        print(json.dumps({"ok": False, "error": "op/args invalidos", "ops": list(OPS.keys())}))
        sys.exit(2)
    op = sys.argv[1]
    try:
        if op == "tts":
            res = tts_speak(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
        else:
            res = OPS[op](sys.argv[2])
        res.setdefault("ok", True)
        print(json.dumps(res))
    except Exception as e:
        print(json.dumps({"ok": False, "error": str(e)}))
        sys.exit(1)


if __name__ == "__main__":
    main()