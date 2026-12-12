export const $ = selector => document.querySelector(selector);

// Generate the wind only after a user gesture. Muting keeps the oscillator in phase.
let audio, wind, audible = false;
function setSound(on) {
  if (!audio) {
    audio = new AudioContext();
    const buffer = audio.createBuffer(1, audio.sampleRate * 12, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < samples.length; ++i) {
      brown = (brown + .02 * (Math.random() * 2 - 1)) / 1.02;
      samples[i] = brown * 3.5;
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    const breathe = audio.createOscillator(), range = audio.createGain();
    breathe.frequency.value = .07;
    range.gain.value = 260;
    breathe.connect(range).connect(filter.frequency);
    wind = audio.createGain();
    wind.gain.value = 0;
    source.connect(filter).connect(wind).connect(audio.destination);
    breathe.start();
    source.start();
  }
  audio.resume();
  const now = audio.currentTime;
  wind.gain.cancelScheduledValues(now);
  wind.gain.setValueAtTime(wind.gain.value, now);
  wind.gain.linearRampToValueAtTime(on ? .5 : 0, now + .8);
  audible = on;
  $('#sound').setAttribute('aria-pressed', String(on));
  $('#enable').textContent = on ? 'Audio enabled' : 'Click anywhere to enable audio';
}
$('#loader').addEventListener('click', event => {
  if (!event.target.closest('#error')) setSound(true);
});
$('#sound').addEventListener('click', () => setSound(!audible));
export function showError(message) {
  $('.meter').hidden = true;
  $('.meter').style.display = 'none';
  $('#enable').hidden = true;
  $('#error p').textContent = message;
  $('#error').hidden = false;
}
