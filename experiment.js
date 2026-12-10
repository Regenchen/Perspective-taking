/* ============================================================================
 * Perspective-taking study (Chatter Lab): jsPsych v8 version
 *
 * Flow:  participant ID -> camera permission -> volume test -> position test -> intro video ->
 *        5 experimental blocks (webcam recorded) -> debrief
 *
 * Participant-facing text is in text.js. Stimuli/design settings are below.
 *
 * Open index.html through a web server (camera access needs https or localhost):
 *     python3 -m http.server 8000     ->  http://localhost:8000
 * Optional URL parameter:  ?pid=ABC123  (skips the participant ID page)
 * ========================================================================== */

/* -------------------------------- CONFIG ---------------------------------- */
const CONFIG = {
  // Same GitHub-hosted stimuli as on Lookit.
  baseUrl: 'https://raw.githubusercontent.com/Regenchen/OHWR-lookit-stimuli/Perspective-taking/',
  // Where recordings + data are sent as soon as they are available: each file is
  // POSTed (raw body) to `<uploadUrl>?filename=<name>`. '/upload' works with
  // server.js. Set to null to skip uploading (needed on GitHub Pages, which has no
  // server): everything is then downloaded as one zip at the end. Any file that
  // fails to upload is also kept and downloaded in the zip.
  uploadUrl: null,
  // Which blocks may come first (the other blocks follow in random order).
  firstBlockCandidates: [1, 2, 3],
  // Recording quality. The browser gives the closest the camera can do, so the
  // actual size is saved in the data file (camera_settings).
  //   720p  ~ 1280x720  at 4 Mbps  -> about 30 MB per minute of recorded video
  //   1080p ~ 1920x1080 at 8 Mbps  -> about 60 MB per minute of recorded video
  camera: { width: 1280, height: 720, videoBitsPerSecond: 4_000_000 },
};

/* --------------------------- PARTICIPANT / STATE --------------------------- */
const params = new URLSearchParams(window.location.search);
let participantId = params.get('pid') ||
  'P' + Math.random().toString(36).slice(2, 8).toUpperCase();

const state = {
  exitRequested: false,
  finished: false,
  recordings: [],      // [{name, blob}] kept in memory when uploadUrl is null
  activeVideo: null,   // handle to the currently running lookit-video trial
  testDate: null,      // YYYY-MM-DD, set when the participant ID is entered
};

// Prefix for every saved file: <participantId>_<testdate>
const slug = (str) => String(str).trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
const fileStem = () => state.testDate
  ? `${slug(participantId)}_${state.testDate}`
  : slug(participantId);

const jsPsych = initJsPsych({
  on_finish: () => { /* all wrap-up happens in the debrief trial */ },
});

/* ------------------------------ STIMULUS TABLE ----------------------------- */
// File names are copied exactly from the Lookit config (including the
// left/right naming differences such as keysduck_ vs duckkeys_).
const BLOCKS = {
  1: { first: 'duck_keys_book',
       left:  ['keysduck_leftblocker',  'book_correct_leftblocker'],
       right: ['duckkeys_rightblocker', 'book_correct_rightblocker'] },
  2: { first: 'spoon_shoe_bear',
       left:  ['bearshoe_leftblocker',  'spoon_correct_leftblocker'],
       right: ['shoebear_rightblocker', 'spoon_correct_rightblocker'] },
  3: { first: 'apple_banana',
       left:  ['apple_correct_leftblocker', 'banana_correct_leftblocker'],
       right: ['apple_correct_rightblocker', 'banana_correct_rightblocker'] },
  4: { first: 'bowl_car',
       left:  ['bowl_correct_leftblocker', 'car_correct_leftblocker'],
       right: ['bowl_correct_rightblocker', 'car_correct_rightblocker'] },
  5: { first: 'hat_cow',
       left:  ['hat_correct_leftblocker', 'cow_correct_leftblocker'],
       right: ['hat_correct_rightblocker', 'cow_correct_rightblocker'] },
};
// Accepts a file name in baseUrl/mp4/ or a full https:// URL.
const mp4 = (name) => name.startsWith('http') ? name : `${CONFIG.baseUrl}mp4/${name}.mp4`;
// Closing clip, played after the last block (same file for every participant).
const ENDING_VIDEO = 'https://raw.githubusercontent.com/Regenchen/OHWR-lookit-stimuli/master/mp4/ending.mp4';

// Block order: the first block is one of `firstBlockCandidates`; the remaining
// four blocks follow in random order.
const firstBlock = jsPsych.randomization.sampleWithoutReplacement(CONFIG.firstBlockCandidates, 1)[0];
const restBlocks = jsPsych.randomization.shuffle(
  [1, 2, 3, 4, 5].filter((b) => b !== firstBlock));
const blockOrder = [firstBlock, ...restBlocks];

// Test-trial schedule: which blocker side each test video gets.
//  - Sides are RANDOM (not alternating) but every child gets exactly 5 leftblocker
//    and 5 rightblocker test trials.
//  - Each block has two stimuli: BLOCKS[b].left[0]/right[0] ("stimulus 0") and
//    BLOCKS[b].left[1]/right[1] ("stimulus 1"). Within a child, stimulus 0 is on the
//    left in 2 or 3 of the 5 blocks and stimulus 1 in the other 3 or 2, so each
//    stimulus appears on each side as equally often as 5 blocks allow.
//  - Block order and the order of the two videos within a block are random.
//  - To avoid long streaks, no more than MAX_SAME_SIDE_IN_A_ROW test trials in a
//    row share a side (set it to 10 to turn this off).
const MAX_SAME_SIDE_IN_A_ROW = 3;

function drawSchedule() {
  const stim0Left = Math.random() < 0.5 ? 2 : 3;   // how many blocks put stimulus 0 on the left
  const pick = (k) => new Set(jsPsych.randomization.shuffle(blockOrder).slice(0, k));
  const leftFor = [pick(stim0Left), pick(5 - stim0Left)]; // blocks where stimulus 0 / 1 is on the left
  const sched = {};   // block number -> [{file, side, stimulus_index}, ...] in presentation order
  blockOrder.forEach((b) => {
    sched[b] = jsPsych.randomization.shuffle([0, 1]).map((idx) => {
      const side = leftFor[idx].has(b) ? 'left' : 'right';
      return { file: BLOCKS[b][side][idx], side, stimulus_index: idx };
    });
  });
  return sched;
}

function longestRun(sched) {
  let best = 0, run = 0, prev = null;
  blockOrder.flatMap((b) => sched[b]).forEach((t) => {
    run = t.side === prev ? run + 1 : 1;
    prev = t.side;
    best = Math.max(best, run);
  });
  return best;
}

let schedule = drawSchedule();
for (let tries = 0; longestRun(schedule) > MAX_SAME_SIDE_IN_A_ROW && tries < 1000; tries++) {
  schedule = drawSchedule();
}

jsPsych.data.addProperties({
  participant_id: participantId,
  block_order: blockOrder.join('-'),
  user_agent: navigator.userAgent,
});

/* ------------------------------ SAVING FILES ------------------------------- */
async function persistFile(filename, blob) {
  if (CONFIG.uploadUrl) {
    try {
      const r = await fetch(`${CONFIG.uploadUrl}?filename=${encodeURIComponent(filename)}`,
                            { method: 'POST', body: blob });
      if (!r.ok) throw new Error(r.status);
      return;
    } catch (err) {
      // Upload failed: keep the file in memory; it goes into the zip at the end.
      console.error('Upload failed, keeping file in memory:', filename, err);
    }
  }
  state.recordings.push({ name: filename, blob });
}

function downloadBlob(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function flushEverything() {
  const dataBlob = new Blob([jsPsych.data.get().json(2)], { type: 'application/json' });
  await persistFile(`${fileStem()}_data.json`, dataBlob);

  // Everything still in memory (all recordings + the data file) goes into ONE zip.
  if (state.recordings.length > 0 && typeof JSZip !== 'undefined') {
    try {
      const zip = new JSZip();
      for (const rec of state.recordings) zip.file(rec.name, rec.blob);
      // webm/mp4 are already compressed, so just store them (fast, no size gain from deflate)
      const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
      downloadBlob(`${fileStem()}.zip`, zipBlob);
      state.recordings = [];
      return;
    } catch (err) {
      console.error('Zipping failed, falling back to separate downloads', err);
    }
  }
  // Fallback: separate downloads
  for (const rec of state.recordings) {
    downloadBlob(rec.name, rec.blob);
    await new Promise((r) => setTimeout(r, 400));
  }
  state.recordings = [];
}

/* ---------------------- CUSTOM PLUGIN: lookit-video ----------------------- */
/* Plays a full-screen video, optionally recording the webcam during it, like
 * Lookit's exp-lookit-video:
 *   - Space pauses; the screen goes black with `pause_text`; Space again
 *     restarts the video from the beginning (restartAfterPause: true).
 *   - Each play-through is saved as its own webcam file ("attempt").
 *   - Requires the camera-permission trial earlier in the timeline if record=true. */
class LookitVideoPlugin {
  static info = {
    name: 'lookit-video',
    version: '1.0.0',
    parameters: {
      video_src:      { type: jsPsychModule.ParameterType.STRING, default: undefined },
      trial_id:       { type: jsPsychModule.ParameterType.STRING, default: 'video' },
      trial_order:    { type: jsPsychModule.ParameterType.INT,    default: 0 },
      file_label:     { type: jsPsychModule.ParameterType.STRING, default: '' },
      record:         { type: jsPsychModule.ParameterType.BOOL,   default: false },
      pause_key:      { type: jsPsychModule.ParameterType.STRING, default: ' ' },
      pause_text:     { type: jsPsychModule.ParameterType.HTML_STRING, default: '' },
      pause_instruction: { type: jsPsychModule.ParameterType.HTML_STRING, default: '' },
      wait_recording_message: { type: jsPsychModule.ParameterType.HTML_STRING, default: '' },
      wait_upload_message:    { type: jsPsychModule.ParameterType.HTML_STRING, default: '' },
    },
    data: {
      video_src: { type: jsPsychModule.ParameterType.STRING },
      trial_id:  { type: jsPsychModule.ParameterType.STRING },
      attempts:  { type: jsPsychModule.ParameterType.COMPLEX },
      completed: { type: jsPsychModule.ParameterType.BOOL },
      exited_early: { type: jsPsychModule.ParameterType.BOOL },
    },
  };

  constructor(jsPsych) { this.jsPsych = jsPsych; }

  trial(display_element, trial) {
    const jsPsych = this.jsPsych;

    return new Promise((resolve) => {
      display_element.innerHTML = `
        <div class="lv-wrap">
          <video playsinline preload="auto"></video>
          <div class="lv-msg"></div>
        </div>`;
      const video = display_element.querySelector('video');
      // Use the preloaded copy if the preload plugin fetched it.
      let preloaded = null;
      try { preloaded = jsPsych.pluginAPI.getVideoBuffer(trial.video_src); } catch (e) { /* not preloaded */ }
      video.src = preloaded || trial.video_src;
      const msg = display_element.querySelector('.lv-msg');

      const data = { video_src: trial.video_src, trial_id: trial.trial_id,
                     attempts: [], completed: false, exited_early: false };
      let attemptNo = 0;
      let current = null;           // info about the attempt in progress
      let recorder = null, chunks = [], onData = null;
      let paused = false, finished = false, keyListener = null;

      const showMsg = (html) => { msg.innerHTML = html; msg.style.display = 'flex'; };
      const hideMsg = () => { msg.style.display = 'none'; };

      async function startRecording() {
        if (!trial.record) return;
        const stream = jsPsych.pluginAPI.getCameraStream();
        const defaultRecorder = jsPsych.pluginAPI.getCameraRecorder();
        if (!stream || !defaultRecorder) { console.warn('No camera; run camera-permission first.'); return; }
        // Own recorder so we can set a higher bitrate than the browser default.
        recorder = new MediaRecorder(stream, {
          mimeType: defaultRecorder.mimeType,
          videoBitsPerSecond: CONFIG.camera.videoBitsPerSecond,
        });
        const track = stream.getVideoTracks()[0];
        if (track) current.camera_settings = track.getSettings();
        chunks = [];
        onData = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        recorder.addEventListener('dataavailable', onData);
        await new Promise((res) => {
          recorder.addEventListener('start', res, { once: true });
          recorder.start();
        });
        current.recording_started_at = Date.now();
      }

      function stopRecording() {
        if (!recorder || recorder.state === 'inactive') return Promise.resolve(null);
        return new Promise((res) => {
          recorder.addEventListener('stop', () => {
            recorder.removeEventListener('dataavailable', onData);
            res(new Blob(chunks, { type: recorder.mimeType || 'video/webm' }));
          }, { once: true });
          recorder.stop();
        });
      }

      async function endAttempt(completed) {
        if (!current) return;
        const att = current;
        current = null;
        att.completed = completed;
        att.ended_at = Date.now();
        const blob = await stopRecording();
        if (blob) {
          const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
          const order = String(trial.trial_order).padStart(2, '0');
          const label = trial.file_label ? `_${slug(trial.file_label)}` : '';
          att.file = `${fileStem()}_T${order}_${trial.trial_id}${label}_attempt${att.attempt}.${ext}`;
          await persistFile(att.file, blob);
        }
        data.attempts.push(att);
      }

      async function startAttempt() {
        attemptNo += 1;
        current = { attempt: attemptNo, recording_started_at: null, video_playing_at: null };
        video.currentTime = 0;
        if (trial.record) showMsg(trial.wait_recording_message);
        await startRecording();
        hideMsg();
        video.addEventListener('playing', () => {
          if (current && !current.video_playing_at) current.video_playing_at = Date.now();
        }, { once: true });
        try { await video.play(); }
        catch (err) { console.error('Video play failed:', err); }
      }

      async function finish() {
        if (finished) return;
        finished = true;
        if (keyListener) jsPsych.pluginAPI.cancelKeyboardResponse(keyListener);
        state.activeVideo = null;
        video.pause();
        if (trial.record && current) showMsg(trial.wait_upload_message);
        await endAttempt(data.completed);
        display_element.innerHTML = '';
        resolve(data);
      }

      video.addEventListener('ended', () => { data.completed = true; finish(); });
      video.addEventListener('error', () => {
        console.error('Video error for', trial.video_src);
        showMsg('Sorry, this video could not be loaded.');
        setTimeout(finish, 2000);
      });

      // Pause / restart with the space bar
      keyListener = jsPsych.pluginAPI.getKeyboardResponse({
        callback_function: async () => {
          if (finished) return;
          if (!paused) {
            paused = true;
            video.pause();
            showMsg(`<div>Paused<br><br><span style="font-size:20px">${trial.pause_text}<br><br>
                     ${trial.pause_instruction}</span></div>`);
            await endAttempt(false);
          } else {
            paused = false;
            await startAttempt();
          }
        },
        valid_responses: [trial.pause_key],
        rt_method: 'performance',
        persist: true,
        allow_held_key: false,
      });

      // Hooks used by the global "exit study" handler
      state.activeVideo = {
        suspend: () => { if (!paused) video.pause(); },
        resume:  () => { if (!paused && !finished) video.play().catch(() => {}); },
        abort:   () => { data.exited_early = true; finish(); },
      };

      startAttempt();
    });
  }
}

/* ------------- CUSTOM PLUGIN: camera-permission (one prompt, one click) ------------- */
/* Replaces jsPsych's initialize-camera, which asks for permission on load, then
 * shows a device picker, then asks again after the button click. Here the
 * participant clicks one button and the browser asks exactly once. If access is
 * denied or fails, an explanation and a "try again" button are shown. */
class CameraPermissionPlugin {
  static info = {
    name: 'camera-permission',
    version: '1.0.0',
    parameters: {
      message:       { type: jsPsychModule.ParameterType.HTML_STRING, default: '' },
      button_label:  { type: jsPsychModule.ParameterType.STRING, default: 'Continue' },
      error_message: { type: jsPsychModule.ParameterType.HTML_STRING, default: '' },
      retry_label:   { type: jsPsychModule.ParameterType.STRING, default: 'Try again' },
      width:         { type: jsPsychModule.ParameterType.INT, default: null },
      height:        { type: jsPsychModule.ParameterType.INT, default: null },
    },
    data: { camera_settings: { type: jsPsychModule.ParameterType.COMPLEX } },
  };

  constructor(jsPsych) { this.jsPsych = jsPsych; }

  trial(display_element, trial) {
    const jsPsych = this.jsPsych;
    return new Promise((resolve) => {
      const video = { facingMode: 'user' };
      if (trial.width) video.width = { ideal: trial.width };
      if (trial.height) video.height = { ideal: trial.height };

      const render = (failed) => {
        display_element.innerHTML = `
          <div class="page centered">
            ${trial.message}
            ${failed ? `<p style="color:#b00020">${trial.error_message}</p>` : ''}
            <p><button class="jspsych-btn" id="cam-btn">${failed ? trial.retry_label : trial.button_label}</button></p>
          </div>`;
        display_element.querySelector('#cam-btn').addEventListener('click', request);
      };

      async function request(e) {
        e.currentTarget.disabled = true;
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
          jsPsych.pluginAPI.initializeCameraRecorder(stream);
          const track = stream.getVideoTracks()[0];
          display_element.innerHTML = '';
          resolve({ camera_settings: track ? track.getSettings() : null });
        } catch (err) {
          console.error('Camera/microphone access failed:', err);
          render(true);
        }
      }

      render(false);
    });
  }
}

/* ------------------------------- EXIT HANDLING ----------------------------- */
// F1 or Ctrl+X -> confirm -> skip the rest and go to the debriefing.
document.addEventListener('keydown', (e) => {
  const isExit = e.key === 'F1' || (e.ctrlKey && e.key.toLowerCase() === 'x');
  if (!isExit || state.exitRequested || state.finished) return;
  e.preventDefault();
  if (state.activeVideo) state.activeVideo.suspend();
  const ok = window.confirm(TEXT.exitConfirm);
  if (!ok) { if (state.activeVideo) state.activeVideo.resume(); return; }
  state.exitRequested = true;
  if (state.activeVideo) state.activeVideo.abort();
  else jsPsych.finishTrial({ exited_early: true });
});

// Generic browser warning if the tab is closed mid-study.
window.addEventListener('beforeunload', (e) => {
  if (!state.finished) { e.preventDefault(); e.returnValue = ''; }
});

// Wrap a node so it is skipped once the parent has chosen to exit.
const guard = (node) => ({ timeline: [node], conditional_function: () => !state.exitRequested });

/* ============================== TIMELINE PIECES ============================== */

/* ---- 0. Participant ID ----
 * If the link contains ?pid=XXXX the ID is taken from the link and this page is
 * skipped. Without it, the parent is asked to type the ID. */
const pidFromUrl = params.get('pid') ? slug(params.get('pid')) : '';

function startSession(id) {
  participantId = slug(id) || participantId;
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  state.testDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  jsPsych.data.addProperties({ participant_id: participantId, test_date: state.testDate });
}

const idEntry = {
  timeline: [{
    type: jsPsychSurveyHtmlForm,
    preamble: `<div class="page">${TEXT.participantId.intro}</div>`,
    html: `<div class="centered" style="line-height:3">
      <label>${TEXT.participantId.label}<br>
        <input type="text" name="participant_id" required size="20" autocomplete="off"></label>
    </div>`,
    button_label: TEXT.participantId.button,
    data: { trial_id: 'participant-id' },
    on_finish: (data) => {
      startSession(data.response.participant_id);
      data.response = { participant_id: participantId };
    },
  }],
  conditional_function: () => {
    if (pidFromUrl) { startSession(pidFromUrl); return false; }
    return true;
  },
};

/* ---- 1. Camera + microphone permission (needed for recording) ---- */
const cameraSetup = {
  type: CameraPermissionPlugin,
  message: TEXT.cameraSetup.message,
  button_label: TEXT.cameraSetup.button,
  error_message: TEXT.cameraSetup.error,
  retry_label: TEXT.cameraSetup.retry,
  width: CONFIG.camera.width,
  height: CONFIG.camera.height,
  data: { trial_id: 'camera-permission' },
};

/* ---- 2. Volume test: sound plays by itself; "play again" repeats it ---- */
const volumeTest = {
  timeline: [{
    type: jsPsychAudioButtonResponse,
    stimulus: `${CONFIG.baseUrl}mp3/OHPr_PT_sampleaudio.mp3`,
    prompt: `<div class="page centered">${TEXT.volumeTest.prompt}</div>`,
    choices: [TEXT.volumeTest.buttonHeard, TEXT.volumeTest.buttonReplay],
    response_allowed_while_playing: false,
    data: { trial_id: 'volume-test' },
  }],
  loop_function: (data) => data.last(1).values()[0].response === 1, // replay if "play again"
};

/* ---- 3. Position test: live camera preview ---- */
const positionTest = {
  type: jsPsychMirrorCamera,
  prompt: `<div class="page centered">${TEXT.positionTest.prompt}</div>`,
  button_label: TEXT.positionTest.button,
};

/* ---- 4. Experimental blocks ---- */
const preloadAll = {
  type: jsPsychPreload,
  video: [mp4('preperation')].concat(blockOrder.flatMap((b) => [
    mp4(BLOCKS[b].first),
    ...schedule[b].map((t) => t.file).map(mp4),
  ])),
  message: TEXT.video.loading,
  show_progress_bar: true,
  continue_after_error: true,
};
preloadAll.video.push(mp4(ENDING_VIDEO));

// trial_order = position among ALL video trials (intro = 1, then each block's
// first video and its two test videos), whether or not they are recorded.
let videoCounter = 0;
const videoTrial = (trial_id, file, record, extraData = {}, fileLabel = '') => ({
  type: LookitVideoPlugin,
  video_src: mp4(file),
  trial_id,
  trial_order: ++videoCounter,
  file_label: fileLabel,
  record,
  pause_text: TEXT.video.pauseText,
  pause_instruction: TEXT.video.pauseInstruction,
  wait_recording_message: TEXT.video.waitRecording,
  wait_upload_message: TEXT.video.waitUpload,
  data: { ...extraData, trial_id, trial_order: videoCounter, video_file: file, recorded: record },
});

// Intro video before block 1 (recorded, like on Lookit).
const introVideo = videoTrial('intro-video', 'preperation', true, { phase: 'intro' });

// Each block: a non-recorded "first" video, then the two recorded test videos
// (order and blocker side come from `schedule`). Recorded files include the
// stimulus name, e.g. LK042_2026-12-10_T03_block3-video1_apple_correct_leftblocker_attempt1.webm
function buildBlock(b, position) {
  const def = BLOCKS[b];
  const info = { phase: 'experiment', block: b, block_position: position };
  return [
    videoTrial(`block${b}-first`, def.first, false, { ...info, role: 'first' }),
    ...schedule[b].map((t, i) =>
      videoTrial(`block${b}-video${i + 1}`, t.file, true,
        { ...info, role: 'test', test_order: i + 1, blocker_side: t.side, stimulus_index: t.stimulus_index },
        t.file)),
  ];
}
const experimentTrials = blockOrder.flatMap((b, i) => buildBlock(b, i + 1));

// Ending clip after the last block. Not recorded (set the 3rd argument to true to record it).
const endingVideo = videoTrial('ending-video', ENDING_VIDEO, false, { phase: 'ending' });

/* ---- 5. Debriefing + saving ---- */
const debrief = {
  type: jsPsychHtmlButtonResponse,
  stimulus: `<div class="page">${TEXT.debrief.body}</div>`,
  choices: [TEXT.debrief.button],
  data: { trial_id: 'debrief' },
  on_start: () => {
    const s = jsPsych.pluginAPI.getCameraStream && jsPsych.pluginAPI.getCameraStream();
    if (s) s.getTracks().forEach((t) => t.stop());
  },
  on_finish: async () => {
    state.finished = true;
    await flushEverything();
  },
};

const goodbye = {
  type: jsPsychHtmlButtonResponse,
  stimulus: `<div class="page">${TEXT.debrief.goodbye}</div>`,
  choices: [],
};

/* ================================ RUN ======================================== */
const timeline = [
  idEntry,
  cameraSetup,
  volumeTest,
  positionTest,
  guard(preloadAll),
  guard(introVideo),
  ...experimentTrials.map(guard),
  guard(endingVideo),
  debrief,
  goodbye,
];

jsPsych.run(timeline);
