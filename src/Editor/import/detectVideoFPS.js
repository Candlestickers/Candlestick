// Share the bundled decoder and file mount between FPS detection and frame extraction
export function runVideoWorker(file, task, onResult, timeoutMs = 6000) {
  const base = new URL('corelibs/ffmpeg/', document.baseURI).href;
  let script, worker;
  let stopped = false;
  let timeout = setTimeout(() => finish(null), 6000);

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

  function finish(result) {
    if (stopped) return;
    stop();
    onResult(result);
  }

  async function run() {
    try {
      worker = new window.FFmpegWASM.FFmpeg();
      await worker.load({ coreURL: base + 'ffmpeg-core.js', wasmURL: base + 'ffmpeg-core.wasm' });
      // Read the original file on demand without copying the whole video into WASM
      await worker.createDir('/input');
      await worker.mount('WORKERFS', { blobs: [{ name: 'video', data: file }] }, '/input');
      // Keep decoding long videos while the worker is still making progress
      const resetTimeout = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => finish(null), timeoutMs);
      };
      worker.on('progress', resetTimeout);
      resetTimeout();
      finish(await task(worker));
    } catch {
      // Let the caller fall back when the worker or codec is unavailable
      finish(null);
    }
  }

  if (window.FFmpegWASM) {
    run();
  } else {
    script = document.createElement('script');
    script.src = base + 'ffmpeg.umd.js';
    script.onload = run;
    script.onerror = () => finish(null);
    document.head.appendChild(script);
  }
  return stop;
}

export default function detectVideoFPS(file, onResult) {
  return runVideoWorker(file, async worker => {
    await worker.ffprobe([
      '-v', 'error', '-select_streams', 'V:0', '-show_entries', 'stream=avg_frame_rate,r_frame_rate',
      '-of', 'json', '-o', 'fps.json', '/input/video',
    ]);
    const { streams } = JSON.parse(await worker.readFile('fps.json', 'utf8'));
    const track = streams[0];
    for (const rate of [track.avg_frame_rate, track.r_frame_rate]) {
      const [frames, seconds] = (rate || '').split('/').map(Number);
      const fps = frames / seconds;
      if (Number.isFinite(fps) && fps > 0) return Number(fps.toFixed(3));
    }
    return null;
  }, onResult);
}
