"""Build phase-matched CC0 diesel loops from a local copy of Freesound #243783."""
from pathlib import Path
import argparse
import numpy as np
import soundfile as sf
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, resample_poly, sosfiltfilt

ROOT = Path(__file__).resolve().parents[1]
RATE = 24000
# Clip start (seconds), estimated firing rate (Hz), slope (Hz/s), pulses.
# Keep complete four-stroke cycles, plus eight pulses for the seam.
CLIPS = [
    ("idle", 8, 26, 0, 76),
    ("crawl", 28, 33, 0, 56),
    ("drive", 43.68, 50.5, 0, 52),
    ("pull", 94.65, 71, 4.8, 80),
    ("rev", 92.28, 73, 17, 76),
]


def level_bands(spectrum, samples, pulses, crossovers, sigma, gain_limits):
    """Smooth the spectral envelope around the loop without retiming pulses."""
    hz = np.fft.rfftfreq(samples, 1/RATE)
    position = np.arange(samples)*pulses/samples
    y = np.zeros(samples)
    previous = 1.
    for lo, hi, reduction in crossovers:
        t = np.clip((hz - lo)/(hi - lo), 0, 1)
        upper = t*t*(3 - 2*t)
        a = np.fft.irfft(spectrum*(previous-upper), n=samples)
        previous = upper
        if reduction:
            power = np.mean(a.reshape(pulses, -1)**2, axis=1)
            smooth = gaussian_filter1d(power, sigma, mode='wrap')
            gain = np.clip((power.mean()/smooth)**(.5*reduction), *gain_limits)
            a *= np.interp(position, np.arange(pulses)+.5, gain, period=pulses)
        y += a
    return y


def steady_load(x, pulses):
    """Tame the once-per-loop surge from the accelerating takes only."""
    # Work on the loop as a circle. The firing fundamental and multiples
    # fall exactly on bins k*pulses, so leave those unchanged. Wind and
    # handling rumble around the firing frequency can otherwise beat with
    # the engine and come back as a soft thud once a second.
    spectrum = np.fft.rfft(x)
    hz = np.fft.rfftfreq(len(x), 1/RATE)
    order = np.arange(len(hz)) % pulses == 0
    def fade(low, high):
        t = np.clip((hz - low)/(high - low), 0, 1)
        return t*t*(3 - 2*t)
    keep = .115 + .17*fade(175, 245) + .715*fade(300, 510)
    spectrum *= np.where(order, 1., keep)
    # Level the changing mic distance and rapidly changing load separately
    # in the body and rattle bands. Keep individual combustion transients.
    bands = [(100, 122, .65), (176, 205, .83), (275, 320, .9),
             (440, 530, .83), (660, 730, .83), (870, 1030, .85),
             (1250, 1550, .8), (1960, 2270, .78), (4100, 4600, .78),
             (RATE, 2*RATE, .67)]
    return level_bands(spectrum, len(x), pulses, bands, 1.45, (.66, 1.58))


def steady_texture(x, pulses):
    """Reduce the recurring change in rattle and air noise at constant RPM."""
    # The broadband level can be steady while narrow bands take turns
    # swelling. Follow those bands on the crank clock, leaving the exhaust
    # fundamental alone. No compressor or second loop is needed at runtime.
    edges = (250, 345, 450, 565, 700, 840, 1000, 1190, 1400, 1700,
             2100, 2500, 3000, 3550, 4200, 4900, 5800, 6800, 8000, 9600, RATE)
    bands = [(135, 160, 0)] + [(f*.97, f*1.03, .94) for f in edges]
    return level_bands(np.fft.rfft(x), len(x), pulses, bands, 1.1, (.66, 1.52))


def render(source, start, hz, slope, pulses, *, moving):
    fs = source.samplerate
    source.seek(round((start - .25)*fs))
    # The preview channels are near-perfect polarity inverses. Summing
    # them to mono would mostly leave codec noise.
    x = source.read(round((pulses/hz + 1.15)*fs), always_2d=True)[:, 0]
    x = resample_poly(x, RATE, fs)
    x = sosfiltfilt(butter(3, 23, "highpass", fs=RATE, output="sos"), x)
    t = np.arange(len(x))/RATE - .25
    # Demodulate the firing fundamental and follow small speed changes.
    # Retiming in crank angle prevents an accelerating take from looping
    # as a repeated pitch ramp. The exhaust harmonics remain intact.
    reference = hz*t + .5*slope*t*t
    band = sosfiltfilt(butter(3, 4, fs=RATE, output="sos"),
                       x*np.exp(-2j*np.pi*reference))
    cycles = reference + np.unwrap(np.angle(band))/(2*np.pi)
    cycles -= np.ceil(cycles[RATE//4])
    n, fade = pulses + 8, 8
    region = (cycles >= -1) & (cycles <= n + 1)
    assert np.all(np.diff(cycles[region]) > 0) and cycles.max() > n
    samples = round((np.interp(n, cycles[region], t[region])
                     - np.interp(0, cycles[region], t[region])) * RATE / n)
    y = np.interp(np.arange(n*samples)/samples, cycles[region], x[region])
    seam = fade*samples
    weight = np.sin(np.linspace(0, np.pi/2, seam))**2
    y[:seam] = y[-seam:]*(1 - weight) + y[:seam]*weight
    y = y[:-seam]
    if slope:
        y = steady_load(y, pulses)
    if moving:
        y = steady_texture(y, pulses)
    y -= y.mean()
    y *= min(.18/np.std(y), .94/np.max(np.abs(y)))
    assert abs(y[-1] - y[0]) < np.max(np.abs(np.diff(y)))
    return y


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("recording", nargs="?", type=Path, default=ROOT/".cache/fastson.mp3")
    parser.add_argument("--out", type=Path, default=ROOT/".cache/diesel")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    with sf.SoundFile(args.recording) as source:
        for name, start, hz, slope, pulses in CLIPS:
            y = render(source, start, hz, slope, pulses, moving=name != "idle")
            sf.write(args.out/f"{name}.wav", y, RATE, subtype="PCM_16")
            print(f"{name:6} {len(y)/RATE:.3f}s {30*pulses*RATE/len(y):.1f} rpm, "
                  f"rms {np.std(y):.3f}, peak {np.max(np.abs(y)):.3f}")


if __name__ == "__main__":
    main()
