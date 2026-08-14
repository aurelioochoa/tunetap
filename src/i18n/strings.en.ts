// The English table AND the Strings type — the type is the single description of
// every user-visible string in the game (design doc §11). `strings.es.ts` must cover
// every key; a content test in `strings.test.ts` proves it, so a missing Spanish
// string fails `npm test`.

export interface Strings {
  // Menu
  menuPlay: string;
  menuGuide: string;
  menuSettings: string;
  menuSubtitle: string;
  back: string;
  // Guide
  guideTitle: string;
  guideIntro: string;
  guideControls: string;
  guidePc: string;
  guideMobile: string;
  guideHolds: string;
  guideScores: string;
  guideScoring: string;
  guideStars: string;
  // Settings
  settingsTitle: string;
  sound: string;
  darkMode: string;
  // Shelf
  shelfTitle: string;
  addYourSong: string;
  addYourSongHint: string;
  yourSongs: string;
  importDelete: string;
  importDeleteConfirm: string;
  locked: string;
  /** "★ {stars} to unlock" — a bare star count read as stars already earned. */
  unlockAt: string;
  /** The progress bar's accessible name — the bar itself is drawn, not written. */
  starProgressLabel: string;
  /** Under the bar: how many stars to the next milestone. */
  moreToUnlock: string;
  /** Under the bar once every milestone is passed — nothing left to count down to. */
  allSongsOpen: string;
  difficulty: string;
  best: string;
  // Import screen
  importTitle: string;
  importListening: string;
  importNotes: string;
  importBpm: string;
  importPlay: string;
  importOtherFile: string;
  importTooBig: string;
  importDecodeFailed: string;
  importTooShort: string;
  importNoBeats: string;
  // Play screen
  pause: string;
  resume: string;
  quit: string;
  mute: string;
  unmute: string;
  reducedMotion: string;
  // Results
  score: string;
  stars: string;
  perfect: string;
  good: string;
  miss: string;
  retry: string;
  backToSongs: string;
  newBest: string;
}

export const EN: Strings = {
  menuPlay: 'Play',
  menuGuide: 'How to play',
  menuSettings: 'Settings',
  menuSubtitle: 'Tap the beat',
  back: 'Back',
  guideTitle: 'How to play',
  guideIntro: 'Bubbles fall down four lanes. Tap each one as it crosses the glowing line.',
  guideControls: 'Controls',
  guidePc: 'On a computer, press D, F, J, K — or the arrow keys.',
  guideMobile: 'On a phone or tablet, touch the lane the bubble is falling in.',
  guideHolds: 'Holds: keep pressing until the trail ends.',
  guideScores: 'Scoring',
  guideScoring: 'Perfect (+300) and Good (+150) hits build your score. A miss breaks your combo.',
  guideStars: 'Earn 3 stars for a nearly perfect song. Collect stars to unlock new songs.',
  settingsTitle: 'Settings',
  sound: 'Sound',
  darkMode: 'Dark mode',
  shelfTitle: 'Songs',
  addYourSong: 'Add your song',
  addYourSongHint: 'Pick an audio file from your device',
  yourSongs: 'Your songs',
  importDelete: 'Remove this song',
  importDeleteConfirm: 'Sure?',
  locked: 'Locked',
  unlockAt: '★ {stars} to unlock',
  starProgressLabel: 'Stars collected: {stars} of {max}',
  moreToUnlock: '{stars} more to unlock',
  allSongsOpen: 'Every song is open!',
  difficulty: 'Difficulty',
  best: 'Best',
  importTitle: 'Add your song',
  importListening: 'Listening to your song…',
  importNotes: 'notes',
  importBpm: 'BPM',
  importPlay: 'Play it!',
  importOtherFile: 'Try another file',
  importTooBig: "This one is too big — pick a file under 15 MB.",
  importDecodeFailed: "I couldn't read that file. Try an MP3, M4A, OGG or WAV.",
  importTooShort: 'That song is too short — pick one at least 5 seconds long.',
  importNoBeats: "I couldn't find a beat in that one. Try another song!",
  pause: 'Pause',
  resume: 'Resume',
  quit: 'Quit',
  mute: 'Mute',
  unmute: 'Sound on',
  reducedMotion: 'Less motion',
  score: 'Score',
  stars: 'Stars',
  perfect: 'Perfect',
  good: 'Good',
  miss: 'Almost',
  retry: 'Again',
  backToSongs: 'Songs',
  newBest: 'New best!',
};