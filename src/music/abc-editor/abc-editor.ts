import abcjs from "abcjs";
import { Track } from "../abc-track/track.ts";

export interface AbcEditorTargets {
  /** Container the per-track sections are appended into. */
  container: HTMLElement;
  /** Template holding the markup for a single track (see abc-editor.astro). */
  template: HTMLTemplateElement;
}

export class AbcEditor {
  private container: HTMLElement;
  private template: HTMLTemplateElement;
  private tracks: Track[] = [];

  constructor({ container, template }: AbcEditorTargets) {
    this.container = container;
    this.template = template;
  }

  render(abc: string, base = 0): void {
    // Let abcjs split the document into tunes rather than doing it by hand: a
    // TuneBook parses the source exactly the way renderAbc does internally, so
    // each tune's source string below is what abcjs would render on its own.
    const tunes = new abcjs.TuneBook(abc).tunes;

    // Reconcile the track sections with the number of tunes in the source,
    // reusing existing tracks so playback state isn't torn down on every keystroke.
    while (this.tracks.length > tunes.length) {
      this.tracks.pop()!.dispose();
    }
    while (this.tracks.length < tunes.length) {
      const root = this.template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      this.container.appendChild(root);
      this.tracks.push(new Track(root));
    }

    // Each track renders its own tune: they carry independent transpose amounts,
    // and renderAbc's params (visualTranspose) apply per call, not per tune.
    this.tracks.forEach((track, i) => track.update(tunes[i].abc, base));
  }
}
