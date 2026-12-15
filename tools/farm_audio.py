"""Render Farm Village's original CC0 loop masters using only the standard library."""
from array import array
from math import exp, pi, sin
from pathlib import Path
from random import Random
from sys import byteorder
from wave import open as wav_open

RATE = 16000
ROOT = Path(__file__).resolve().parents[1] / "public" / "audio"


def pluck(track, start, midi, length, gain, harmonics):
    frequency = 440 * 2 ** ((midi - 69) / 12)
    offset = round(start * RATE)
    for index in range(round(length * RATE)):
        time = index / RATE
        phase = 2 * pi * frequency * time
        attack = min(1, time * 110)
        envelope = attack * exp(-time * 4) * min(1, (length - time) * 7)
        signal = sum(weight * sin(phase * multiple) for multiple, weight in harmonics)
        track[(offset + index) % len(track)] += gain * envelope * signal


def write(name, track):
    path = ROOT / name
    pcm = array("h", (round(max(-.98, min(.98, value)) * 32767) for value in track))
    if byteorder != "little":
        pcm.byteswap()
    with wav_open(str(path), "wb") as output:
        output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        output.writeframes(pcm.tobytes())


def music():
    beat = .64
    chords = [(48, 55, 59, 64), (45, 52, 55, 60), (41, 48, 52, 57), (43, 50, 57, 62),
              (48, 55, 60, 67), (40, 47, 55, 64), (41, 48, 52, 60), (43, 50, 55, 59)]
    melody = [[72, None, 76, 79], [76, 74, 72, None], [69, None, 72, 76], [74, None, 71, None],
              [72, 67, 72, 79], [76, None, 74, 71], [72, 69, 67, None], [74, 71, None, None]]
    track = [0.0] * round(beat * 4 * len(chords) * RATE)
    guitar = ((1, 1), (2, .27), (3, .11), (4, .05))
    bells = ((1, 1), (2, .17), (3, .045))
    for measure, chord in enumerate(chords):
        start = measure * beat * 4
        pluck(track, start, chord[0], 1.65, .15, guitar)
        for index, pitch in enumerate((chord[1], chord[2], chord[3], chord[2], chord[1]), 1):
            pluck(track, start + index * beat * .5, pitch, 1.45, .08, guitar)
        for index, pitch in enumerate(melody[measure]):
            if pitch is not None:
                pluck(track, start + index * beat, pitch, 1.25, .071, bells)
                pluck(track, start + index * beat + .17, pitch, 1.3, .013, bells)
    write("meadow-music.wav", track)


def ambience():
    length = 12
    track = [0.0] * (length * RATE)
    rng = Random(805)
    low = slow = 0.0
    for index in range(len(track)):
        low += .09 * (rng.uniform(-1, 1) - low)
        slow += .01 * (low - slow)
        time = index / RATE
        seam = min(1, time * 3, (length - time) * 3)
        track[index] = (low * .11 + slow * .2) * (.7 + .3 * sin(time / length * pi * 4)) * seam
    for start, pitch in [(2, 1930), (2.24, 2190), (2.46, 2020), (8.44, 1720), (8.7, 1860)]:
        phase = 0.0
        duration = .18
        for index in range(round(RATE * duration)):
            progress = index / (RATE * duration)
            phase += (pitch + 710 * sin(progress * pi) - 400 * progress) * 2 * pi / RATE
            track[round(start * RATE) + index] += .085 * sin(progress * pi) ** 3 * (sin(phase) + .12 * sin(2 * phase))
    write("meadow-air.wav", track)


def drizzle():
    rng = Random(4269)
    length = 8
    track = [0.0] * (length * RATE)
    last = low = 0.0
    for index in range(len(track)):
        noise = rng.uniform(-1, 1)
        low += .17 * (noise - low)
        time = index / RATE
        seam = min(1, time * 6, (length - time) * 6)
        track[index] = seam * ((noise - low) * .035 + low * .13 + (noise-last) * .015)
        last = noise
    write("cove-rain.wav", track)


if __name__ == "__main__":
    ROOT.mkdir(parents=True, exist_ok=True)
    music()
    ambience()
    drizzle()
