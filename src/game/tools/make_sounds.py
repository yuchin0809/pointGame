# コメットすいはんき の効果音とBGMを作るプログラム（全部ここで作った音。ほかのゲームの音は使っていない）
# 動かし方： python3 src/game/tools/make_sounds.py   （numpy が必要）
# できたもの： assets/game/sound/*.wav （22050Hz・モノラル・16bit）
# 音を変えたくなったら、この中の数字や「楽譜」を書きかえて、もう一度動かす
import os
import wave
import numpy as np

SR = 22050  # 1秒あたりの点の数（ファミコンっぽい音なので、これくらいで十分）
OUT = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'assets', 'game', 'sound')
rng = np.random.default_rng(7)


# ---------- 部品：音のもと ----------
def t_of(dur):
    return np.arange(int(SR * dur)) / SR


def phase_of(freq, dur):
    # 周波数が時間で変わってもなめらかにつながるように、位相を足していく
    n = int(SR * dur)
    f = np.broadcast_to(np.asarray(freq, dtype=float), (n,)) if np.ndim(freq) == 0 else np.asarray(freq, dtype=float)
    return np.cumsum(f) / SR


def square(freq, dur, duty=0.5):
    ph = phase_of(freq, dur) % 1.0
    return np.where(ph < duty, 1.0, -1.0)


def tri(freq, dur):
    ph = phase_of(freq, dur) % 1.0
    return 4 * np.abs(ph - 0.5) - 1


def saw(freq, dur):
    ph = phase_of(freq, dur) % 1.0
    return 2 * ph - 1


def sine(freq, dur):
    return np.sin(2 * np.pi * phase_of(freq, dur))


def noise(dur):
    return rng.uniform(-1, 1, int(SR * dur))


def lowpass(x, k):
    # かんたんなこもらせ（k が小さいほどこもる）
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += k * (v - acc)
        y[i] = acc
    return y


def sweep(f0, f1, dur, curve=1.0):
    k = np.linspace(0, 1, int(SR * dur)) ** curve
    return f0 * (f1 / f0) ** k


def env(n, a=0.005, d=0.0, s=1.0, r=0.05, dur=None):
    # 音の大きさの形（立ち上がり a・下がる d・続く大きさ s・消える r）
    total = n
    out = np.ones(total)
    A = int(SR * a)
    D = int(SR * d)
    R = int(SR * r)
    if A > 0:
        out[:A] = np.linspace(0, 1, A)
    if D > 0:
        out[A:A + D] = np.linspace(1, s, len(out[A:A + D]))
        out[A + D:] = s
    if R > 0 and R < total:
        out[-R:] *= np.linspace(1, 0, R)
    return out


def decay(n, speed):
    return np.exp(-np.arange(n) / SR * speed)


def mix(*parts):
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[:len(p)] += p
    return out


def seq(*parts):
    return np.concatenate(parts)


def silence(dur):
    return np.zeros(int(SR * dur))


def note_hz(name):
    # 'C5' 'F#4' → 周波数
    names = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    base = names[name[0]]
    rest = name[1:]
    if rest.startswith('#'):
        base += 1
        rest = rest[1:]
    elif rest.startswith('b'):
        base -= 1
        rest = rest[1:]
    octave = int(rest)
    midi = 12 * (octave + 1) + base
    return 440.0 * 2 ** ((midi - 69) / 12)


def save(name, x, peak=0.8):
    x = np.asarray(x, dtype=float)
    m = np.max(np.abs(x)) or 1.0
    x = x / m * peak
    data = (np.clip(x, -1, 1) * 32767).astype('<i2')
    path = os.path.join(OUT, name + '.wav')
    with wave.open(path, 'wb') as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes(data.tobytes())
    print(f'{name}.wav  {len(x) / SR:.2f}秒  {os.path.getsize(path) // 1024}KB')


# ---------- 効果音 ----------
def make_sfx():
    # ザコを倒した「ポンッ」
    d = 0.09
    x = square(sweep(900, 180, d), d, 0.5) * decay(int(SR * d), 30) * 0.7
    x = mix(x, lowpass(noise(0.05), 0.3) * decay(int(SR * 0.05), 60) * 0.5)
    save('pop', x, 0.55)

    # コメを拾った「ピロッ」
    x = seq(square(1320, 0.035, 0.25) * 0.8, square(1760, 0.07, 0.25) * decay(int(SR * 0.07), 30))
    save('coin', x, 0.45)

    # アイテムを拾った（ふりかけ・お茶）
    x = seq(*[square(note_hz(n), 0.045, 0.25) * env(int(SR * 0.045), r=0.01) for n in ['C6', 'E6', 'G6', 'C7']])
    save('item', x, 0.5)

    # 格納庫で買った「チャリン」
    x = seq(square(1568, 0.05, 0.25), square(2093, 0.18, 0.25) * decay(int(SR * 0.18), 14))
    x = mix(x, sine(4186, 0.23) * decay(int(SR * 0.23), 18) * 0.3)
    save('buy', x, 0.5)

    # 当たった（ダメージ）
    d = 0.28
    x = mix(square(sweep(320, 70, d), d, 0.5) * decay(int(SR * d), 9), noise(d) * decay(int(SR * d), 18) * 0.6)
    save('hit', x, 0.75)

    # ビーム発射・体当たり「ビュオーン」
    d = 0.5
    x = mix(saw(sweep(1100, 140, d, 0.6), d) * decay(int(SR * d), 5) * 0.6,
            lowpass(noise(d), 0.25) * decay(int(SR * d), 4))
    save('beam', x, 0.6)

    # ボス接近の警報「ウーウー」
    parts = []
    for i in range(4):
        f = 880 if i % 2 == 0 else 622
        parts.append(square(f, 0.16, 0.5) * env(int(SR * 0.16), a=0.01, r=0.03))
        parts.append(silence(0.06))
    save('warn', seq(*parts), 0.45)

    # 10コンボごとの「キラン」
    d = 0.3
    x = mix(sine(1568, d), sine(2349, d) * 0.6, sine(3136, d) * 0.3) * decay(int(SR * d), 12)
    save('combo', x, 0.45)

    # 炊きあがりRUSH
    d = 0.28
    up = square(sweep(300, 1300, d, 0.7), d, 0.25) * 0.6
    stab = mix(*[square(note_hz(n), 0.35, 0.5) * 0.3 for n in ['C5', 'E5', 'G5', 'C6']]) * decay(int(SR * 0.35), 6)
    save('rush', seq(up, stab), 0.6)

    # SUPER RUSH
    arp = seq(*[square(note_hz(n), 0.05, 0.25) for n in ['C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7']])
    stab = mix(*[square(note_hz(n), 0.5, 0.5) * 0.25 for n in ['C5', 'G5', 'C6', 'E6', 'G6']]) * decay(int(SR * 0.5), 4)
    save('super', seq(arp, stab), 0.6)

    # 金ピーマン「キラキラ」
    parts = []
    for i in range(9):
        f = 2000 + rng.uniform(0, 2200)
        parts.append(sine(f, 0.05) * decay(int(SR * 0.05), 30))
    save('gold', seq(*parts), 0.4)

    # ボスの怒りモード「グオォ」
    d = 0.7
    vib = 1 + 0.08 * np.sin(2 * np.pi * 14 * t_of(d))
    x = mix(saw(sweep(130, 65, d) * vib, d) * env(int(SR * d), a=0.03, r=0.2), lowpass(noise(d), 0.1) * 0.6)
    save('rage', x, 0.7)

    # 連鎖爆発・花火「パンッ」
    d = 0.08
    save('tick', lowpass(noise(d), 0.5) * decay(int(SR * d), 45), 0.45)

    # ボスの体力が0になった瞬間「ドンッ」
    d = 0.4
    x = mix(sine(sweep(140, 38, d), d) * decay(int(SR * d), 8), noise(0.15) * decay(int(SR * 0.15), 25) * 0.7)
    save('finish', x, 0.85)

    # ボスの大爆発「ドドーン」
    d = 1.8
    x = mix(sine(sweep(90, 30, d), d) * decay(int(SR * d), 2.2) * 1.2,
            lowpass(noise(d), 0.18) * decay(int(SR * d), 2.0),
            noise(0.3) * decay(int(SR * 0.3), 14) * 0.6)
    save('boss', x, 0.9)

    # やられた
    d = 0.9
    wob = 1 + 0.05 * np.sin(2 * np.pi * 9 * t_of(d))
    x = square(sweep(650, 90, d) * wob, d, 0.5) * env(int(SR * d), a=0.01, r=0.3)
    save('death', x, 0.6)

    # 動画でコンティニュー（復活）
    x = seq(*[tri(note_hz(n), 0.07) * env(int(SR * 0.07), r=0.01) for n in ['C5', 'G5', 'C6', 'E6', 'G6']],
            mix(tri(note_hz('C7'), 0.35), square(note_hz('C6'), 0.35, 0.25) * 0.3) * decay(int(SR * 0.35), 6))
    save('revive', x, 0.6)


# ---------- 曲（ファミコンっぽい3つの音＋ドラム） ----------
def render_song(bpm, bars, lead, bass, chords, drums=True, lead_wave='square', lead_duty=0.25, lead_vol=0.32,
                bass_vol=0.42, arp_vol=0.1, swing=0.0):
    eighth = 60 / bpm / 2
    total = int(round(SR * eighth * 8 * bars))
    out = np.zeros(total)

    def put(x, at):
        i = int(round(at * SR))
        j = min(total, i + len(x))
        if i < total:
            out[i:j] += x[:j - i]

    # メロディ： [(音名 or None, 8分の何個ぶん), ...] を小節ごとに
    pos = 0.0
    for bar in lead:
        for name, n in bar:
            dur = n * eighth
            if name:
                f = note_hz(name)
                vib = 1 + 0.004 * np.sin(2 * np.pi * 6 * t_of(dur))
                w = square(f * vib, dur, lead_duty) if lead_wave == 'square' else tri(f * vib, dur)
                put(w * env(len(w), a=0.004, d=0.06, s=0.75, r=min(0.04, dur * 0.3)) * lead_vol, pos)
            pos += dur

    # ベース：8分で、根音（とオクターブ）をきざむ
    pos = 0.0
    for bar in bass:
        for name, n in bar:
            dur = n * eighth
            if name:
                f = note_hz(name)
                w = tri(f, dur)
                put(w * env(len(w), a=0.003, r=min(0.02, dur * 0.3)) * bass_vol, pos)
            pos += dur

    # 和音のアルペジオ（16分で小さく）
    six = eighth / 2
    for b, chord in enumerate(chords):
        notes = [note_hz(n) for n in chord]
        for k in range(16):
            f = notes[k % len(notes)]
            w = square(f, six, 0.125) * env(int(SR * six), a=0.002, r=0.01)
            put(w * arp_vol, (b * 8 * eighth) + k * six)

    # ドラム：1・3拍目にキック、2・4拍目にスネア、8分でハイハット
    if drums:
        kick = sine(sweep(150, 45, 0.12), 0.12) * decay(int(SR * 0.12), 25) * 0.55
        snare = mix(lowpass(noise(0.12), 0.6) * decay(int(SR * 0.12), 28) * 0.32, tri(190, 0.06) * decay(int(SR * 0.06), 40) * 0.2)
        hat = (noise(0.03) - lowpass(noise(0.03), 0.3)) * decay(int(SR * 0.03), 120) * 0.12
        for b in range(bars):
            for e in range(8):
                at = (b * 8 + e) * eighth
                if e in (0, 4):
                    put(kick, at)
                if e in (2, 6):
                    put(snare, at)
                put(hat, at)
    # ループのつなぎ目で「プチッ」といわないように、ほんの少しだけ前後をなめらかに
    fade = int(SR * 0.004)
    out[:fade] *= np.linspace(0, 1, fade)
    out[-fade:] *= np.linspace(1, 0, fade)
    return out


def bass_line(roots, pattern='drive'):
    # roots: 小節ごとの根音 ['C3', 'A2', ...]（2つなら半分ずつ）
    bars = []
    for r in roots:
        rs = r if isinstance(r, list) else [r]
        bar = []
        per = 8 // len(rs)
        for x in rs:
            hi = x[:-1] + str(int(x[-1]) + 1)
            for k in range(per):
                if pattern == 'drive':
                    bar.append((x if k % 2 == 0 else hi, 1))
                else:
                    bar.append((x if k % 4 != 3 else hi, 1))
        bars.append(bar)
    return bars


def make_bgm():
    # ---- 道中の曲（明るく、ちょっとおどけた感じ。ハ長調・144）----
    lead = [
        [('E5', 2), ('G5', 1), ('A5', 1), ('G5', 2), ('E5', 1), ('C5', 1)],
        [('D5', 1), ('E5', 1), ('C5', 2), ('A4', 2), (None, 2)],
        [('F5', 2), ('A5', 1), ('C6', 1), ('A5', 2), ('F5', 1), ('G5', 1)],
        [('A5', 1), ('G5', 1), ('F5', 1), ('D5', 1), ('G5', 4)],
        [('E5', 2), ('G5', 1), ('A5', 1), ('G5', 2), ('E5', 1), ('C6', 1)],
        [('B5', 2), ('G5', 1), ('E5', 1), ('B4', 2), (None, 2)],
        [('A5', 1), ('G5', 1), ('F5', 1), ('A5', 1), ('G5', 1), ('F5', 1), ('D5', 1), ('B4', 1)],
        [('C5', 4), (None, 2), ('G4', 1), ('B4', 1)],
        [('C6', 2), ('A5', 1), ('F5', 1), ('C6', 2), ('D6', 1), ('C6', 1)],
        [('B5', 2), ('G5', 1), ('D5', 1), ('B5', 2), ('C6', 1), ('B5', 1)],
        [('G5', 2), ('E5', 1), ('B4', 1), ('G5', 2), ('A5', 1), ('G5', 1)],
        [('E5', 3), (None, 1), ('C5', 1), ('D5', 1), ('E5', 1), ('G5', 1)],
        [('F5', 2), ('D5', 1), ('A4', 1), ('F5', 1), ('G5', 1), ('A5', 2)],
        [('G5', 2), ('D5', 1), ('B4', 1), ('G5', 1), ('A5', 1), ('B5', 2)],
        [('C6', 1), ('A5', 1), ('F5', 1), ('C6', 1), ('D6', 1), ('C6', 1), ('A5', 1), ('F5', 1)],
        [('G5', 2), ('B5', 2), ('D6', 2), (None, 2)],
    ]
    roots = ['C3', 'A2', 'F2', 'G2', 'C3', 'E2', ['F2', 'G2'], 'C3', 'F2', 'G2', 'E2', 'A2', 'D3', 'G2', 'F2', 'G2']
    chords = [['C5', 'E5', 'G5'], ['A4', 'C5', 'E5'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'],
              ['C5', 'E5', 'G5'], ['E4', 'G4', 'B4'], ['F4', 'A4', 'C5'], ['C5', 'E5', 'G5'],
              ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'], ['E4', 'G4', 'B4'], ['A4', 'C5', 'E5'],
              ['D4', 'F4', 'A4'], ['G4', 'B4', 'D5'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5']]
    save('bgm_stage', render_song(144, 16, lead, bass_line(roots, 'walk'), chords), 0.75)

    # ---- ボスの曲（イ短調・160。せまってくる感じ）----
    a = [
        [('A4', 1), ('C5', 1), ('E5', 1), ('A5', 1), ('G5', 1), ('E5', 1), ('C5', 1), ('E5', 1)],
        [('A5', 2), ('G5', 1), ('A5', 1), ('B5', 2), ('C6', 2)],
        [('C6', 1), ('B5', 1), ('A5', 1), ('F5', 1), ('A5', 2), ('C6', 2)],
        [('B5', 1), ('A5', 1), ('G5', 1), ('D5', 1), ('G5', 2), ('B5', 2)],
        [('E6', 2), ('D6', 1), ('C6', 1), ('B5', 1), ('C6', 1), ('A5', 2)],
        [('E5', 1), ('A5', 1), ('C6', 1), ('E6', 1), ('D6', 2), ('C6', 2)],
        [('D6', 1), ('C6', 1), ('A5', 1), ('F5', 1), ('D6', 2), ('F6', 2)],
        [('E6', 2), ('D6', 1), ('B5', 1), ('G#5', 2), ('E5', 2)],
    ]
    b = [
        [('A5', 3), ('E5', 1), ('A5', 1), ('B5', 1), ('C6', 2)],
        [('B5', 1), ('A5', 1), ('G#5', 1), ('A5', 1), ('E5', 4)],
        [('F5', 2), ('A5', 2), ('C6', 2), ('F6', 2)],
        [('E6', 1), ('D6', 1), ('C6', 1), ('B5', 1), ('G5', 4)],
        [('A5', 1), ('C6', 1), ('E6', 1), ('A6', 1), ('G6', 1), ('E6', 1), ('C6', 1), ('A5', 1)],
        [('B5', 2), ('C6', 2), ('D6', 2), ('E6', 2)],
        [('F6', 2), ('E6', 1), ('D6', 1), ('C6', 1), ('A5', 1), ('D6', 2)],
        [('E5', 1), ('G#5', 1), ('B5', 1), ('E6', 1), ('G#6', 2), (None, 2)],
    ]
    roots = ['A2', 'A2', 'F2', 'G2', 'A2', 'A2', 'D2', 'E2'] * 2
    chords = ([['A4', 'C5', 'E5'], ['A4', 'C5', 'E5'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'],
               ['A4', 'C5', 'E5'], ['A4', 'C5', 'E5'], ['D4', 'F4', 'A4'], ['E4', 'G#4', 'B4']] * 2)
    save('bgm_boss', render_song(160, 16, a + b, bass_line(roots, 'drive'), chords, lead_duty=0.5, lead_vol=0.27,
                                 arp_vol=0.12), 0.75)

    # ---- クリアのファンファーレ（1回だけ）----
    lead = [[('G4', 1), ('C5', 1), ('E5', 1), ('G5', 1), ('C6', 4)],
            [('A5', 1), ('B5', 1), ('C6', 1), ('D6', 1), ('E6', 4)],
            [(None, 8)]]
    bass = [[('C3', 4), ('G2', 4)], [('F2', 4), ('G2', 2), ('C3', 2)], [(None, 8)]]
    chords = [['C5', 'E5', 'G5'], ['C5', 'E5', 'G5'], ['C5', 'E5', 'G5']]
    x = render_song(150, 3, lead, bass, chords[:2], drums=False, lead_duty=0.5, lead_vol=0.4)
    # 最後に和音をジャーン
    end = mix(*[square(note_hz(n), 1.0, 0.25) * 0.18 for n in ['C5', 'E5', 'G5', 'C6']]) * decay(int(SR * 1.0), 3)
    i = int(SR * 60 / 150 / 2 * 16)
    x[i:i + len(end)] += end[:len(x) - i]
    save('jingle_clear', x, 0.7)

    # ---- やられたときの曲（しょんぼり）----
    lead = [[('G4', 2), ('F#4', 2), ('F4', 2), ('E4', 2)], [('D#4', 2), ('D4', 2), ('C#4', 4)]]
    bass = [[('C3', 8)], [('F#2', 8)]]
    save('jingle_over', render_song(110, 2, lead, bass, [], drums=False, lead_wave='tri', lead_vol=0.45, arp_vol=0), 0.6)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    make_sfx()
    make_bgm()
