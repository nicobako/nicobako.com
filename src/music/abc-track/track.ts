import abcjs from "abcjs";
import type { SynthObjectController, TuneObject } from "abcjs";
import "abcjs/abcjs-audio.css";
import { soundFontOptions } from "./soundfont.ts";

/**
 * One rendered tune that can be redrawn: notation, warnings, playback, and — where its
 * markup has the buttons — downloads and a transpose row.
 *
 * Shared by the ABC editor, which keeps one per tune in its source, and by
 * `components/AbcTrack.astro`, which is one of these drawn at build time and mounted in
 * the browser. Everything past the notation, the warnings and the audio is optional: the
 * constructor wires up whichever of the `data-*` hooks the markup carries, so a page
 * decides what a track offers by what it renders, not by a flag here.
 */

export interface TrackOptions {
  /** Whether abcjs's playback widget shows its tempo-warp control. */
  warp?: boolean;
}

function triggerDownload(url: string, filename: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function fileBaseName(tune: TuneObject | null): string {
  const title = tune?.metaText?.title?.trim();
  const slug = title?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug || "tune";
}

export class Track {
  readonly root: HTMLElement;
  private notation: HTMLElement;
  private warnings: HTMLElement;
  private status: HTMLElement | null;
  private synthControl: SynthObjectController | null = null;
  private tune: TuneObject | null = null;
  private source = "";
  private transposeValue: HTMLElement | null;
  /** Visual/playback transpose in semitones; the `.abc` source is left as-is. */
  private transpose = 0;
  /**
   * The transpose the *source* came with — an etude's key, say — which the reader's
   * −/+ is relative to. A template without a transpose row carries the base alone.
   */
  private base = 0;

  constructor(root: HTMLElement, { warp = false }: TrackOptions = {}) {
    this.root = root;
    this.notation = root.querySelector("[data-notation]")!;
    this.warnings = root.querySelector("[data-warnings]")!;
    this.status = root.querySelector("[data-status]");
    this.transposeValue = root.querySelector("[data-transpose-value]");
    const audio = root.querySelector<HTMLElement>("[data-audio]")!;

    // A track can be drawn without playback (`data-audio-enabled="false"`), for a page of
    // many short examples where a transport bar under each one is clutter.
    const wantsAudio = root.dataset.audioEnabled !== "false";
    if (wantsAudio && abcjs.synth.supportsAudio()) {
      this.synthControl = new abcjs.synth.SynthController();
      this.synthControl.load(audio, undefined, {
        displayLoop: true,
        displayRestart: true,
        displayPlay: true,
        displayProgress: true,
        displayWarp: warp,
      });
    } else if (wantsAudio) {
      audio.textContent = "Audio playback isn't supported in this browser.";
    }

    root.querySelector("[data-download-abc]")?.addEventListener("click", () => {
      this.downloadAbcText();
    });
    root.querySelector("[data-download-wav]")?.addEventListener("click", () => {
      this.say("Rendering audio…");
      this.downloadWav()
        .then(() => {
          this.say("");
        })
        .catch(() => {
          this.say("Couldn't render audio for download.");
        });
    });
    root.querySelector("[data-download-midi]")?.addEventListener("click", () => {
      try {
        this.downloadMidi();
        this.say("");
      } catch {
        this.say("Couldn't generate a MIDI file.");
      }
    });

    // Optional: a page whose key is decided elsewhere (the etude builder's) renders the
    // template without this row.
    root.querySelector("[data-transpose-down]")?.addEventListener("click", () => {
      this.setTranspose(this.transpose - 1);
    });
    root.querySelector("[data-transpose-up]")?.addEventListener("click", () => {
      this.setTranspose(this.transpose + 1);
    });
  }

  /**
   * Point the track at a new source (one tune, as split out by abcjs) and draw it.
   * `base` is the transpose the source is already written to expect.
   */
  update(source: string, base = 0): void {
    this.source = source;
    this.base = base;
    this.draw();
  }

  private say(message: string): void {
    if (this.status) this.status.textContent = message;
  }

  /** What actually reaches abcjs: the source's own key plus whatever the reader added. */
  private effective(): number {
    return this.base + this.transpose;
  }

  private setTranspose(semitones: number): void {
    const clamped = Math.max(-24, Math.min(24, semitones));
    if (clamped === this.transpose) return;
    this.transpose = clamped;
    if (this.transposeValue) {
      this.transposeValue.textContent = clamped > 0 ? `+${clamped}` : `${clamped}`;
    }
    this.draw();
  }

  /**
   * Render this track's source into its notation element, applying the current
   * transpose, and re-prime playback. `visualTranspose` shifts both the notation
   * and the tune object feeding the synth, so notation, playback, WAV and MIDI
   * all follow the transpose; only the `.abc` download keeps the original source.
   */
  private draw(): void {
    const tunes = abcjs.renderAbc(this.notation, this.source, {
      responsive: "resize",
      visualTranspose: this.effective(),
    });
    const tune = tunes[0] ?? null;
    this.tune = tune;

    this.warnings.textContent = tune?.warnings?.length
      ? tune.warnings.map((w) => w.replace(/<\/?[^>]+>/g, "")).join("\n")
      : "";

    if (this.synthControl && tune) {
      // visualTranspose only shifts the notation: abcjs treats it as a
      // transposing-instrument offset and subtracts it back out of the MIDI so
      // the sound stays at concert pitch. Pass a matching midiTranspose so
      // playback follows the notation. (see abc_midi_sequencer.js)
      void this.synthControl.setTune(tune, false, {
        midiTranspose: this.effective(),
        ...soundFontOptions(this.source),
      });
      // abcjs's SynthController only primes audio for a tune the first time
      // Play is pressed: setTune() never clears the isLoaded/isLoading flags
      // it sets during that first priming, so without this, editing after
      // playing once would keep playing (or, if a note ever failed to load,
      // get permanently stuck "loading") the stale tune. Reset both so the
      // next Play re-primes against the tune we just rendered.
      const internal = this.synthControl as unknown as { isLoaded: boolean; isLoading: boolean };
      internal.isLoaded = false;
      internal.isLoading = false;
    }
  }

  dispose(): void {
    this.root.remove();
  }

  private downloadAbcText(): void {
    const blob = new Blob([this.source], { type: "text/plain;charset=utf-8" });
    triggerDownload(URL.createObjectURL(blob), `${fileBaseName(this.tune)}.abc`);
  }

  private async downloadWav(): Promise<void> {
    if (!this.tune) return;
    const midiBuffer = new abcjs.synth.CreateSynth();
    await midiBuffer.init({ visualObj: this.tune, options: { midiTranspose: this.effective(), ...soundFontOptions(this.source) } });
    await midiBuffer.prime();
    triggerDownload(midiBuffer.download(), `${fileBaseName(this.tune)}.wav`);
  }

  private downloadMidi(): void {
    if (!this.tune) return;
    const bytes = abcjs.synth.getMidiFile(this.tune, { midiOutputType: "binary", midiTranspose: this.effective() }) as Uint8Array<ArrayBuffer>;
    const blob = new Blob([bytes], { type: "audio/midi" });
    triggerDownload(URL.createObjectURL(blob), `${fileBaseName(this.tune)}.midi`);
  }
}
