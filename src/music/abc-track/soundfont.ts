/**
 * Where abcjs fetches the sampled notes it plays a tune with.
 *
 * abcjs plays each note from its own MP3, fetched on first Play from
 * `<soundFontUrl><instrument>-mp3/<note>.mp3` (abcjs's `load-note.js`), and by default
 * that URL is on paulrosen.github.io, which is out of reach offline.
 *
 * So the one instrument this site's music plays on — acoustic grand piano, abcjs's
 * default when a tune names no MIDI program — is served from the site itself, under
 * `public/soundfonts/FluidR3_GM/`. Being files in `dist/`, the integration in
 * `src/pwa/integration.mjs` precaches them like any page: 88 notes, about 2.2 MB, which
 * is the price of playback working offline from the first install. They are the same
 * FluidR3_GM samples abcjs loads by default, so nothing sounds different. abcjs's note
 * table runs past the top of the piano, to C9; those thirteen notes don't exist upstream
 * either, so the folder holds exactly the 88 there are.
 *
 * A tune that asks for any other sound — a MIDI program, drums, a chord or bass
 * instrument, a percussion map — still fetches from abcjs's own host. The service worker
 * answers for the drum kit from the copy in `percussion-mp3/` beside the piano (61 notes,
 * about 0.6 MB), keeps each other note it fetches, and offline plays one it never fetched
 * on this piano instead (`remoteSample` in `src/pwa/service-worker.js`).
 *
 * The samples are CC BY 3.0; the credit the licence asks for is in `CREDITS.txt` beside
 * them.
 */

/** The folder abcjs appends `acoustic_grand_piano-mp3/<note>.mp3` to. */
const LOCAL_SOUND_FONT_URL = "/soundfonts/FluidR3_GM/";

/**
 * abcjs scales its own hosted FluidR3 samples by 3 (`create-synth.js`), but recognises
 * them by URL, so from any other address it would play them at a third of the volume.
 * The local copy is the same samples and gets the same factor.
 */
const FLUID_R3_VOLUME = 3;

/**
 * Every ABC directive that makes abcjs play something other than the default piano:
 * `%%MIDI program`, `chordprog`, `bassprog`, `drum`/`drumon`, a move to channel 10
 * (General MIDI percussion), and `%%percmap`. Matched loosely — `I:MIDI=program` and
 * `[I:MIDI program …]` inline forms included — because a false positive only costs
 * falling back to the remote samples, and a miss costs a silent note.
 */
const OTHER_INSTRUMENT = /MIDI\s*=?\s*(?:program|chordprog|bassprog|drum|drumon|channel)\b|percmap/i;

/** The audio options for a tune, by whether the site's own piano can play all of it. */
export function soundFontOptions(source: string): { soundFontUrl?: string; soundFontVolumeMultiplier?: number } {
  if (OTHER_INSTRUMENT.test(source)) return {};
  return { soundFontUrl: LOCAL_SOUND_FONT_URL, soundFontVolumeMultiplier: FLUID_R3_VOLUME };
}
