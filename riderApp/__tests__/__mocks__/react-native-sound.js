class Sound {
  constructor(_file, _base, callback) {
    callback?.(null);
  }

  play() {}
  stop() {}
  pause() {}
  setNumberOfLoops() {}
  release() {}
}

Sound.MAIN_BUNDLE = 0;
Sound.LIBRARY = 1;

module.exports = Sound;
