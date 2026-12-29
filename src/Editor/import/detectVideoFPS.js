// Use the bundled classic worker so the browser and native apps read the same metadata
export default function detectVideoFPS(file, onResult) {
  const base = new URL('corelibs/ffmpeg/', document.baseURI).href;
  let script, worker;
  let stopped = false;
  const timeout = setTimeout(() => finish(null), 6000);

  function stop() {
    stopped = true;
    clearTimeout(timeout);
    if (script) {
      script.onload = script.onerror = null;
      script.remove();
    }
    worker?.terminate();
    worker = null;
  }

  function finish(fps) {
    if (stopped) return;
    stop();
    onResult(fps);
  }

  async function probe() {
    try {
      worker = new window.FFmpegWASM.FFmpeg();
      await worker.load({ coreURL: base + 'ffmpeg-core.js', wasmURL: base + 'ffmpeg-core.wasm' });
      // Read the original file on demand without copying the whole video into WASM
      await worker.createDir('/input');
      await worker.mount('WORKERFS', { blobs: [{ name: 'video', data: file }] }, '/input');
      await worker.ffprobe([
        '-v', 'error', '-select_streams', 'V:0', '-show_entries', 'stream=avg_frame_rate,r_frame_rate',
        '-of', 'json', '-o', 'fps.json', '/input/video',
      ]);
      const { streams } = JSON.parse(await worker.readFile('fps.json', 'utf8'));
      const track = streams[0];
      for (const rate of [track.avg_frame_rate, track.r_frame_rate]) {
        const [frames, seconds] = (rate || '').split('/').map(Number);
        const fps = frames / seconds;
        if (Number.isFinite(fps) && fps > 0) return finish(Number(fps.toFixed(3)));
      }
    } catch {
      // An unavailable worker or unreadable rate should never block importing
    }
    finish(null);
  }

  if (window.FFmpegWASM) {
    probe();
  } else {
    script = document.createElement('script');
    script.src = base + 'ffmpeg.umd.js';
    script.onload = probe;
    script.onerror = () => finish(null);
    document.head.appendChild(script);
  }
  return stop;
}
