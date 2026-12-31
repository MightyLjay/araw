let audio: AudioContext | undefined

/** Browsers only allow sound after a tap, so call this from the tap that starts a rest. */
export function unlockAudio() {
  try {
    audio ??= new AudioContext()
    void audio.resume()
  } catch {
    // No sound on this device. The timer still shows "Rest over".
  }
}

/** Three short beeps, and a buzz on phones that support it (iPhones do not). */
export function playRestOver() {
  navigator.vibrate?.([200, 100, 200])
  if (!audio) return
  for (const delay of [0, 0.25, 0.5]) {
    const start = audio.currentTime + delay
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = 880
    volume.gain.setValueAtTime(0.0001, start)
    volume.gain.exponentialRampToValueAtTime(0.3, start + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
    tone.connect(volume).connect(audio.destination)
    tone.start(start)
    tone.stop(start + 0.2)
  }
}
