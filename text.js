/* ============================================================================
 * ALL PARTICIPANT-FACING TEXT LIVES HERE: edit freely.
 *
 * - Values are HTML strings (use <p>, <strong>, <br>, <img src="...">, etc.).
 * - Written with backticks (`...`) so they can span several lines.
 * - Keep this file loaded BEFORE experiment.js (index.html already does).
 * ========================================================================== */
const TEXT = {

  /* ---- Step 0: participant ID (also used in the saved file names) ---- */
  participantId: {
    intro: `
      <h2>Welcome!</h2>
      <p>Please enter the participant ID we gave you.</p>`,
    label: 'Participant ID',
    button: 'Continue',
  },

  /* ---- Step 1: camera + microphone permission ---- */
  cameraSetup: {
    message: `
      <h2>Camera and microphone</h2>
      <p>This study records video and sound. After you click the button, your browser will ask for
      permission. Please click <strong>Allow</strong>.</p>`,
    button: 'Continue',
    error: `We couldn't access your camera and microphone. Please click <strong>Allow</strong> when asked,
            make sure no other program is using them, then try again.`,
    retry: 'Try again',
  },

  /* ---- Step 2: volume test (plays automatically; button appears when it ends) ---- */
  volumeTest: {
    prompt: `
      <h2>Volume check 🔊</h2>
      <p>You should hear a voice say: <strong>“I see a cat.”</strong></p>
      <p>Can you hear it clearly?</p>`,
    buttonHeard: 'Yes, I heard it',
    buttonReplay: 'No, play it again',
  },

  /* ---- Step 3: position test (live camera preview) ---- */
  positionTest: {
    prompt: `
      <h2>Camera check 📷</h2>
      <p>Please make sure your child's <strong>whole face</strong> is visible in the picture below.</p>`,
    button: 'Start the study!',
  },

  /* ---- During the videos ---- */
  video: {
    pauseText: "(You'll have a moment to turn around again.)",
    pauseInstruction: 'Press the space bar to restart the video.',
    waitRecording: 'Please wait... <br><br> starting webcam recording',
    waitUpload: 'Please wait... <br><br> uploading video',
    loading: '<p>Please wait while the videos load...</p>',
  },

  /* ---- F1 / Ctrl+X confirmation (plain text, shown in a browser pop-up) ---- */
  exitConfirm: 'Are you sure you want to end the study early? You will be taken to the final page.',

  /* ---- Debriefing ---- */
  debrief: {
    body: `
      <h2>Thank you so much for your participation! 🎁</h2>
      <p>In this study, we investigate whether young children can take on a speaker’s perspective to interpret the
      intended meaning of ambiguous speech. Our language is, in fact, pretty ambiguous. For a somewhat ironic example
      of ambiguity, consider the word "mean". To understand what someone truly means, we must go beyond the literal
      words and consider the speaker’s perspective, thoughts, and communicative intentions. This ability to
      understand language from another person’s point of view is fundamental to successful communication. We are now
      trying to better understand how children develop these abilities.</p>
      <p>To thank you for your participation, we'll be emailing you a $10 Amazon gift card (for Amazon.com). This
      should arrive in your inbox within the next week after we check your experiment video. If you don't hear from
      us by then, feel free to reach out at chatterlab@uchicago.edu.</p>
      <p><strong>Thank you so much for participating! We're so glad to witness part of your child's developmental
      journey.</strong></p>
      <p style="border:2px solid #444; padding:12px; border-radius:6px"><strong>One last step:</strong> when you click
      <strong>Finish</strong>, a zip file with your session's recordings will download to your computer. Please
      <strong>email that zip file to chatterlab@uchicago.edu</strong> so we can receive your child's data and send your
      gift card.</p>`,
    button: 'Finish',
    goodbye: `<h2>All done!</h2>
      <p>Please email the zip file that just downloaded to <strong>chatterlab@uchicago.edu</strong>.
      If you can't find it, check your Downloads folder.</p>
      <p>You may then close this window.</p>`,
  },
};
