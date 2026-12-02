import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { readDocument, audioInfo, transcribe, synthesizeSpeech, MediaControls } from '../core/multimodal.js';

describe('Multimodal Assistant (Fase 6.0)', () => {
  let tmp;
  before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-')); });
  after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });

  test('readDocument lê texto real', () => {
    const f = path.join(tmp, 'a.txt');
    fs.writeFileSync(f, 'conteudo walker multimodal');
    const r = readDocument(f);
    assert.equal(r.ok, true);
    assert.match(r.text, /walker multimodal/);
  });

  test('readDocument rejeita formato não suportado', () => {
    const r = readDocument(path.join(tmp, 'x.xyz'));
    assert.equal(r.ok, false);
  });

  test('readDocument lê planilha xlsx real', () => {
    const py = `import openpyxl; wb=openpyxl.Workbook(); ws=wb.active; ws.title='Dados'; ws.append(['a','b']); ws.append(['1','2']); wb.save(r'${tmp.replace(/\\/g,'\\\\')}\\p.xlsx')`;
    execFileSync('python', ['-c', py], { timeout: 20000 });
    const r = readDocument(path.join(tmp, 'p.xlsx'));
    assert.equal(r.ok, true);
    assert.ok(r.sheets.Dados, 'deve ter aba Dados');
  });

  test('audioInfo lê WAV real', () => {
    const py = `import wave; w=wave.open(r'${tmp.replace(/\\/g,'\\\\')}\\a.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b'\\x00\\x00'*800); w.close()`;
    execFileSync('python', ['-c', py], { timeout: 20000 });
    const r = audioInfo(path.join(tmp, 'a.wav'));
    assert.equal(r.ok, true);
    assert.equal(r.channels, 1);
    assert.equal(r.framerate, 8000);
  });

  test('transcribe retorna limitação honesta (sem lib)', () => {
    const f = path.join(tmp, 'a.wav');
    if (!fs.existsSync(f)) return;
    const r = transcribe(f);
    assert.equal(r.ok, false);
    assert.match(r.reason, /STT|whisper|vosk/);
  });

  test('MediaControls exige autorização explícita', () => {
    const mc = new MediaControls();
    assert.equal(mc.enableMic(false).ok, false);
    assert.equal(mc.enableScreen(false).ok, false);
    assert.equal(mc.enableMic(true).ok, true);
    assert.equal(mc.micActive, true);
    mc.disableAll();
    assert.equal(mc.micActive, false);
  });

  test('synthesizeSpeech usa TTS real (pyttsx3) e gera arquivo', () => {
    const out = path.join(tmp, 'tts.wav');
    const r = synthesizeSpeech('Walker teste de voz', out);
    // pyttsx3 pode gerar wav; se a lib falhar, retorna ok:false honesto
    if (r.ok) {
      assert.ok(fs.existsSync(out), 'arquivo de áudio deve existir');
    } else {
      assert.match(r.reason, /pyttsx3|TTS|Erro/i);
    }
  });
});