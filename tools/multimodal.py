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
    # FASE 8.1: STT real via Vosk (offline). Baixa modelo pt-BR leve (alphacephei)
    # se ausente. NAO usa texto digitado: processa o audio real.
    import os
    model_dir = os.path.join(os.path.dirname(__file__), "vosk-model-pt")
    try:
        import vosk
    except Exception:
        return {"op": "transcribe", "ok": False,
                "reason": "vosk nao instalado (pip install vosk)."}
    if not os.path.isdir(model_dir):
        # Modelo leve pt-BR oficial ( vosk-model-small-pt-0.3, ~40MB )
        import zipfile, urllib.request
        url = "https://alphacephei.com/vosk/models/vosk-model-small-pt-0.3.zip"
        zip_path = os.path.join(os.path.dirname(__file__), "vosk-pt.zip")
        try:
            urllib.request.urlretrieve(url, zip_path)
            with zipfile.ZipFile(zip_path) as z:
                z.extractall(os.path.dirname(__file__))
            os.remove(zip_path)
        except Exception as e:
            return {"op": "transcribe", "ok": False,
                    "reason": f"falha ao baixar modelo pt-BR: {e}"}
    if not os.path.isdir(model_dir):
        return {"op": "transcribe", "ok": False, "reason": "modelo pt-BR ausente."}
    import wave, json as _json
    try:
        wf = wave.open(path, "rb")
        rec = vosk.KaldiRecognizer(vosk.Model(model_dir), wf.getframerate())
        text = ""
        while True:
            data = wf.readframes(4000)
            if len(data) == 0:
                break
            if rec.AcceptWaveform(data):
                text += _json.loads(rec.Result()).get("text", "") + " "
        text += _json.loads(rec.FinalResult()).get("text", "")
        return {"op": "transcribe", "ok": True, "text": text.strip(),
                "engine": "vosk", "model": "small-pt-0.3"}
    except Exception as e:
        return {"op": "transcribe", "ok": False, "reason": f"erro STT: {e}"}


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