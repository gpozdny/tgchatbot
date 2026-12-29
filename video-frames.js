const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const execFile = require('node:util').promisify(require('node:child_process').execFile);

function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try {
    const binary = require('video-ffmpeg');
    if (binary && existsSync(binary)) return binary;
  } catch { /* Optional dependency, try system FFmpeg below. */ }
  return 'ffmpeg';
}

// Return null only for a clip without an audio stream. On decoder failure
// the caller can still try Whisper's native MP4 support.
async function extractAudio(bytes) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tgbot-speech-'));
  try {
    await fs.writeFile(path.join(dir, 'clip.mp4'), bytes, { mode: 0o600 });
    const { stdout } = await execFile(ffmpegPath(), [
      '-nostdin', '-loglevel', 'error', '-threads', '1', '-filter_threads', '1',
      '-protocol_whitelist', 'file', '-f', 'mov', '-i', 'clip.mp4',
      '-map', '0:a:0', '-vn', '-sn', '-dn', '-ac', '1', '-ar', '16000',
      '-af', 'highpass=f=65,dynaudnorm=f=150:g=7:m=8:b=1',
      '-threads', '1', '-c:a', 'flac', '-compression_level', '2', '-f', 'flac', 'pipe:1'
    ], { cwd: dir, encoding: 'buffer', timeout: 20000, killSignal: 'SIGKILL',
      maxBuffer: 16 * 1024 * 1024, windowsHide: true });
    if (stdout.toString('ascii', 0, 4) !== 'fLaC') throw new Error('Empty FLAC');
    return stdout;
  } catch (error) {
    if (/matches no streams/i.test(String(error.stderr))) return null;
    throw error;
  } finally {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

// Verify both video and audio decoding on the host.
async function checkVideoSupport() {
  try {
    const { stdout } = await execFile(ffmpegPath(), [
      '-nostdin', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=s=64x64:r=12:d=1',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:a', 'aac',
      '-threads', '1', '-c:v', 'mpeg4', '-movflags', 'frag_keyframe+empty_moov',
      '-f', 'mp4', 'pipe:1'
    ], { encoding: 'buffer', timeout: 8000, windowsHide: true });
    const result = await extractFrames(stdout, 1);
    console.log('Video ready: FFmpeg MP4 -> JPEG, frames:', result.count);
    if (await extractAudio(stdout)) console.log('Video audio ready: AAC -> FLAC 16 kHz mono');
  } catch (error) {
    console.warn('Video self-test failed:', error.code || error.signal || 'decoding failed');
  }
}

function framePlan(seconds) {
  const count = seconds <= 10 ? 12 : seconds <= 30 ? 24 : seconds <= 60 ? 36 : 48;
  const rows = count === 48 ? 4 : 3;
  return { count, rows, sheets: count / (4 * rows) };
}

let active = 0;
async function extractFrames(bytes, duration) {
  if (active >= 2) throw new Error('Video workers busy');
  active++;
  let dir;
  try {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tgbot-video-'));
    // A seekable file also handles MP4s whose metadata follows the video data.
    await fs.writeFile(path.join(dir, 'clip.mp4'), bytes, { mode: 0o600 });
    const binary = ffmpegPath();
    const run = (args, timeout) => execFile(binary, [
      '-nostdin', '-hide_banner', '-nostats', '-threads', '1', '-filter_threads', '1',
      '-protocol_whitelist', 'file', '-f', 'mov', '-i', 'clip.mp4',
      '-map', '0:v:0', '-an', '-sn', '-dn', ...args
    ], { cwd: dir, timeout, killSignal: 'SIGKILL', windowsHide: true, maxBuffer: 128 * 1024 });

    // Telegram rounds duration to seconds. Read the actual length for short circles.
    const { stderr } = await run(['-frames:v', '1', '-c:v', 'copy', '-f', 'null', '-'], 5000);
    const time = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr);
    const seconds = time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : duration;
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Invalid video duration');
    const { count, rows, sheets } = framePlan(seconds);
    const filters = [
      'setpts=PTS-STARTPTS', 'fps=' + (count / seconds).toFixed(7) + ':round=near',
      'scale=320:320:force_original_aspect_ratio=decrease:flags=fast_bilinear',
      'pad=320:320:(ow-iw)/2:(oh-ih)/2', 'setsar=1', 'tile=4x' + rows
    ];
    await run(['-loglevel', 'error', '-vf', filters.join(','), '-frames:v', String(sheets),
      '-threads', '1', '-q:v', '5', 'sheet-%d.jpg'], 25000);
    const images = [];
    for (let i = 1; i <= sheets; i++) {
      const jpeg = await fs.readFile(path.join(dir, 'sheet-' + i + '.jpg'));
      if (!jpeg.length || jpeg.length > 1024 * 1024) throw new Error('Invalid sheet size');
      images.push('data:image/jpeg;base64,' + jpeg.toString('base64'));
    }
    return { images, seconds, count, rows };
  } finally {
    active--;
    if (dir) await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

module.exports = { extractFrames, extractAudio, framePlan, ffmpegPath, checkVideoSupport };
