"""Generate original circular weather loops and a thunder cue (CC0)."""
from array import array
from math import exp, pi, sin, sqrt
from pathlib import Path
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory
from wave import open as wave_open

RATE = 16_000
OUT = Path(__file__).resolve().parents[1] / 'public/audio'


def bed(seed, profile):
    seconds = 12
    count = seconds * RATE
    rng = Random(seed)
    white = [rng.uniform(-1, 1) for _ in range(count)]

    def smooth(window):
        initial = sum(white[-window:])
        output = []
        for i, value in enumerate(white):
            initial += value - white[i-window]
            output.append(initial/sqrt(window))
        return output

    breeze, rumble, patter = (smooth(window) for window in (70, 2500, 5))
    wind, bass, droplets, hiss = profile
    for i in range(count):
        phase = 2*pi*i/count
        gust = .8 + .14*sin(phase*3) + .06*sin(phase*7+.8)
        yield wind*breeze[i]*gust + bass*rumble[i]*gust + droplets*patter[i] + hiss*white[i]


def thunder():
    rng = Random(625)
    low = 0
    for i in range(RATE*4):
        t = i/RATE
        low = .992*low + .008*rng.uniform(-1, 1)
        envelope = (1-exp(-t*19))*exp(-t*.92)*(1-t/4)
        yield envelope*(low*4 + .08*sin(2*pi*(42*t-2*t*t)))


def export(name, source, rms=.12):
    samples = list(source)
    gain = rms/sqrt(sum(value*value for value in samples)/len(samples))
    pcm = array('h', (round(max(-.94, min(.94, value*gain))*32767) for value in samples))
    with TemporaryDirectory() as tmp:
        path = Path(tmp)/'weather.wav'
        with wave_open(str(path), 'wb') as file:
            file.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
            file.writeframes(pcm.tobytes())
        run(['ffmpeg', '-v', 'error', '-y', '-i', str(path), '-c:a', 'libmp3lame', '-b:a', '32k',
             str(OUT/(name+'.mp3'))], check=True)


if __name__ == '__main__':
    profiles = {
        'weather-wind': (.65,.35,.10,.02),
        'weather-drizzle': (.10,.13,.42,.23),
        'weather-heavy-rain': (.27,.20,.60,.43),
        'weather-storm': (.46,.60,.48,.30),
        'weather-winter': (.65,.59,.13,.02),
        'weather-snow': (.30,.38,.06,.01),
    }
    for i, (name, profile) in enumerate(profiles.items()):
        export(name, bed(243+i, profile))
    export('weather-thunder', thunder(), .15)
