import { runVideoWorker } from './detectVideoFPS'

const DEFAULT_FPS = 12

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(fr.result)
    fr.onerror = reject
    fr.readAsDataURL(blob)
  })
}

// WAV encoder worker
// run in a parallel worker thread and trasnfer the results back
const _WAV_WORKER_SRC = `
self.onmessage = function (e) {
  var channels     = e.data.channels;
  var sampleRate   = e.data.sampleRate;
  var numSamples   = e.data.numSamples;
  var numChannels  = e.data.numChannels;

  var bytesPerSample    = 2;
  var blockAlign        = numChannels * bytesPerSample;
  var byteRate          = sampleRate * blockAlign;
  var wavDataByteLength = numSamples * blockAlign;
  var buffer            = new ArrayBuffer(44 + wavDataByteLength);
  var view              = new DataView(buffer);

  var offset = 0;
  function writeStr(s) { for (var i = 0; i < s.length; i++) view.setUint8(offset++, s.charCodeAt(i)); }
  function write16(v)  { view.setUint16(offset, v, true); offset += 2; }
  function write32(v)  { view.setUint32(offset, v, true); offset += 4; }

  // RIFF / WAVE header
  writeStr('RIFF'); write32(36 + wavDataByteLength); writeStr('WAVE');
  // fmt chunk
  writeStr('fmt '); write32(16); write16(1); write16(numChannels);
  write32(sampleRate); write32(byteRate); write16(blockAlign); write16(16);
  // data chunk
  writeStr('data'); write32(wavDataByteLength);

  // Interleave channels — the hot loop
  for (var i = 0; i < numSamples; i++) {
    for (var ch = 0; ch < numChannels; ch++) {
      var s = channels[ch][i];
      if (s >  1) s =  1;
      if (s < -1) s = -1;
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      offset += 2;
    }
  }

  // Transfer the finished ArrayBuffer back (zero-copy)
  self.postMessage({ buffer: buffer }, [buffer]);
};
`;

function _encodeWavInWorker({ channels, sampleRate, numSamples, numChannels }) {
  return new Promise((resolve, reject) => {
    const blob   = new Blob([_WAV_WORKER_SRC], { type: 'application/javascript' });
    const url    = URL.createObjectURL(blob);
    const worker = new Worker(url);
    URL.revokeObjectURL(url); // worker holds its own internal reference; safe to revoke
    worker.onmessage = (e) => { resolve(e.data.buffer); worker.terminate(); };
    worker.onerror   = (e) => { reject(new Error('WAV worker: ' + e.message)); worker.terminate(); };
    // Transfer the Float32Arrays into the worker — zero-copy, no serialisation overhead
    worker.postMessage({ channels, sampleRate, numSamples, numChannels }, channels.map(ch => ch.buffer));
  });
}

async function extractAudioWavFromMp4(file) {
  const arrayBuf = await file.arrayBuffer()
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  let audioBuf
  try {
    audioBuf = await audioCtx.decodeAudioData(arrayBuf.slice(0)) // Safari needs a copy
  } catch (e) {
    // no audio track — bail out early
    audioCtx.close()
    return null
  }

  const numChannels = audioBuf.numberOfChannels
  const sampleRate  = audioBuf.sampleRate
  const numSamples  = audioBuf.length

  // Copy channel data into fresh transferable Float32Arrays before closing the context
  const channels = []
  for (let ch = 0; ch < numChannels; ch++) {
    const src  = audioBuf.getChannelData(ch)
    const copy = new Float32Array(src.length)
    copy.set(src)
    channels.push(copy)
  }
  audioCtx.close()

  // Hand off the heavy PCM interleave to the worker thread
  const wavBuffer = await _encodeWavInWorker({ channels, sampleRate, numSamples, numChannels })
  return new Blob([wavBuffer], { type: 'audio/wav' })
}

async function decodeVideoFrames(worker, fps, onProgress) {
  await worker.createDir('/frames')
  // Decode in presentation order and sample at the start of each output frame
  // Standard JPEG tables avoid a WASM encoder failure on HD frames
  const status = await worker.exec([
    '-hide_banner', '-loglevel', 'error', '-i', '/input/video', '-map', '0:V:0', '-an',
    '-vf', `fps=${fps}:round=up`, '-q:v', '3', '-huffman', 'default', '/frames/%09d.jpg',
  ])
  if (status !== 0) return null

  const names = (await worker.listDir('/frames'))
    .map(entry => entry.name)
    .filter(name => name.endsWith('.jpg'))
    .sort()
  if (!names.length) return null

  const frames = []
  for (const name of names) {
    const path = '/frames/' + name
    const data = await worker.readFile(path)
    await worker.deleteFile(path)
    frames.push(new Blob([data], { type: 'image/jpeg' }))
    onProgress('Extracting frames…', 60 + Math.round(20 * frames.length / names.length))
  }
  const first = await createImageBitmap(frames[0])
  const { width, height } = first
  first.close()
  return { frames, width, height }
}

// Keep browser decoding available for codecs or devices the bundled worker can't handle
async function captureVideoFrames(file, fps, onProgress) {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true

  function waitFor(event) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('Video decoding timed out')), 15000)
      const fail = () => finish(new Error('Could not decode the video'))
      const ready = () => finish()
      function finish(error) {
        clearTimeout(timer)
        video.removeEventListener(event, ready)
        video.removeEventListener('error', fail)
        if (error) reject(error)
        else resolve()
      }
      video.addEventListener(event, ready)
      video.addEventListener('error', fail)
    })
  }

  try {
    video.src = url
    await waitFor('loadedmetadata')
    const { duration, videoWidth: width, videoHeight: height } = video
    if (!Number.isFinite(duration) || duration <= 0 || !width || !height) throw new Error('Invalid video metadata')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    const count = Math.max(1, Math.round(duration * fps))
    const frames = []
    for (let i = 0; i < count; i++) {
      // On Android, seeked can fire while the previous frame is still visible
      const presented = video.requestVideoFrameCallback && new Promise(resolve => {
        const id = video.requestVideoFrameCallback(() => {
          clearTimeout(timer)
          resolve()
        })
        // Seeking into the same source frame may not trigger another callback
        const timer = setTimeout(() => {
          video.cancelVideoFrameCallback(id)
          resolve()
        }, 300)
      })
      // Seek just inside the frame to avoid rounding back to the previous one
      video.currentTime = Math.min(i / fps + 0.001, duration)
      await waitFor('seeked')
      await presented
      await new Promise(resolve => requestAnimationFrame(resolve))
      ctx.drawImage(video, 0, 0)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9))
      if (!blob) throw new Error('Could not capture a video frame')
      frames.push(blob)
      onProgress('Extracting frames…', Math.round(80 * frames.length / count))
    }
    return { frames, width, height }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

async function extractFramesFromMp4(file, { fps, onProgress }) {
  const result = await new Promise(resolve => runVideoWorker(file, worker => {
    worker.on('progress', ({ progress }) => {
      if (progress > 0 && progress <= 1) onProgress('Decoding video…', 5 + Math.round(55 * progress))
    })
    return decodeVideoFrames(worker, fps, onProgress)
  }, resolve, 120000))
  return result || captureVideoFrames(file, fps, onProgress)
}

async function mp4ToWickFileBlob({ mp4File, fps = DEFAULT_FPS, projectName = 'Imported Video', onProgress = () => {} }) {
    onProgress('Extracting…', 5)

    // Decode audio separately so its duration doesn't add video frames
    const audioPromise  = extractAudioWavFromMp4(mp4File).catch(() => null)
    const framesPromise = extractFramesFromMp4(mp4File, { fps, onProgress })

    const [audioBlob, { frames, width, height }] = await Promise.all([audioPromise, framesPromise])

    if (!frames.length) throw new Error('No frames extracted')

    

    
    onProgress('One more magic spell... ', 99)
    // return a GIFAsset (animated) and optionally a SoundAsset
    const imageDataURLs = await Promise.all(frames.map(blobToDataURL))
    const imageAssets = imageDataURLs.map((src, i) => new window.Wick.ImageAsset({
    filename: `${mp4File.name}_frame_${String(i).padStart(5,'0')}.jpg`,
    src
    }))

    // NOTE: the caller will add these to the *existing* project and create an instance
    return { type: 'gif-sequence', imageAssets, audioBlob, fps, projectName, width, height }




}

const MP4ImportPure = {
  importMP4AsSequence: mp4ToWickFileBlob
}

export default MP4ImportPure
