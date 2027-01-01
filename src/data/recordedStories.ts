import { bindStory } from './lantern';
import gloveTracks from './lanternAudio.json';
import waterTracks from './yamanashiAudio.json';
import gloves from '../../content/tebukuro.txt?raw';
import water from '../../content/yamanashi.txt?raw';

export const stories = {
  tebukuro:bindStory(gloves,gloveTracks),
  yamanashi:bindStory(water,waterTracks),
};

export function recordedLine(text:string) {
  for (const {cues,scenes,tracks} of Object.values(stories)) {
    const cue = cues.find(c => scenes[c.scene].parts[c.line].text === text);
    if (cue) return {excerpt:tracks[cue.scene].voice, interval:[cue.start,cue.end] as [number,number]};
  }
}
