// The Great War menu background on the public pages: the same looping video and bunker ambience as
// the in-game title screen (from the greatwar repo, docs/intro-video and docs/intro-audio).
// Paths have no extension: the site serves each in two formats for browser coverage.
module.exports = {
  // bunker ambience: <path>.mp3 (used everywhere) and <path>.ogg (fallback). Swap the sound here,
  // keeping both files: the page needs the MP3 because Safari misreads Ogg lengths.
  menuAudio: '/media/bunker_ambience_loop_louder',
  // background video: <path>.webm (VP9) and <path>.mp4 (H.264), muted, loops seamlessly.
  // Now our own: inside the command post dugout, lamps swinging (Mac, 21 Nov). The old clip stays as menu_background_loop.
  menuVideo: '/media/bunker_dugout_loop',
  // the first frame: <path>.webp and <path>.jpg, shown first and instead of the video on phones,
  // slow connections and with reduced motion
  menuPoster: '/media/bunker_dugout_poster',
  // the shell hits in the ambience, [seconds into the loop, strength 0..1]: dust shaken down from the dugout's
  // ceiling and the light shafts stirred at each one (menu-bg.js), on the sound's own clock (when muted, the same
  // schedule on the page's clock). Measured from the ambience file's low rumble; remeasure if the sound is swapped.
  menuBooms: [[2.35, 0.34], [5.05, 0.35], [10.75, 0.58], [13.95, 0.36], [17.95, 0.47], [27.1, 0.53], [29.5, 0.44], [32.35, 0.47], [41.3, 0.91], [61.8, 0.81], [64.35, 0.49], [68.7, 0.47], [72.25, 0.88], [75.2, 0.6], [79.5, 0.43], [86.4, 0.44], [90.95, 1], [95.3, 0.51], [99.15, 0.32], [101.6, 0.66], [105.4, 0.55], [110.2, 0.52], [121.75, 0.58], [124.1, 0.66], [131.65, 0.82], [134.95, 0.41], [137.7, 0.66], [144.3, 0.41], [149.65, 0.51], [151.4, 0.44], [154.7, 0.51], [163.25, 0.39], [167.35, 0.43], [172.1, 0.32], [178.6, 0.38], [186.15, 0.52], [191.25, 0.79], [196.6, 0.41], [204.1, 0.7], [206.25, 0.54], [209.05, 0.46], [215.0, 0.68], [221.75, 0.45], [226.35, 0.51], [230.3, 0.36], [232.65, 0.39], [237.65, 0.41], [241.25, 0.42], [252.95, 0.36], [267.0, 0.54], [269.75, 0.33], [286.5, 0.3], [312.6, 0.3]],
  menuBoomLoop: 320,
  audioVolume: 0.4,
  audioFadeSeconds: 2,
};
