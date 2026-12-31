// AI video maker. Load after app.js and addon.js.
(() => {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = `
    <strong>Create AI video</strong>
    <textarea id="vPrompt" rows="4" placeholder="Describe the video" style="width:100%;margin:12px 0"></textarea>
    <select id="vRatio" aria-label="Shape"><option value="16:9">Landscape</option><option value="9:16">Portrait</option></select>
    <select id="vSeconds" aria-label="Length"><option value="3">3 sec</option><option value="5" selected>5 sec</option><option value="8">8 sec</option></select>
    <button id="vMake">Generate</button> <button id="vFlow">Free: open in Google Flow</button> <button id="vClose">Close</button>
    <p id="vStatus" role="status" style="margin:12px 0"></p>
    <video id="vPlayer" controls hidden style="width:100%;max-height:50vh"></video>
    <a id="vSave" download="ai-video.mp4" hidden>Download video</a>`;
  document.body.appendChild(dialog);

  const open = document.createElement('button');
  open.textContent = '🎬 Video';
  open.onclick = () => dialog.showModal();
  document.querySelector('header').appendChild(open);
  $('vClose').onclick = () => dialog.close();

  // Google Flow has no API: copy the prompt, then open Flow in a new tab
  $('vFlow').onclick = () => {
    const text = $('vPrompt').value.trim();
    if (text) navigator.clipboard.writeText(text)
      .then(() => $('vStatus').textContent = 'Prompt copied. Paste it into Flow.',
            () => $('vStatus').textContent = 'Copy your prompt before switching to Flow.');
    window.open('https://flow.google', '_blank', 'noopener');
  };

  let making = false;
  $('vMake').onclick = async () => {
    const text = $('vPrompt').value.trim();
    if (making || !text) return;
    const code = prompt('Enter the video code');
    if (!code) return;
    making = true;
    $('vStatus').textContent = 'Creating your video. This can take a few minutes…';
    try {
      const result = await server('createVideo', userId, text, $('vRatio').value, $('vSeconds').value, code);
      const bytes = Uint8Array.from(atob(result.data), c => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
      $('vPlayer').src = $('vSave').href = url;
      $('vPlayer').hidden = $('vSave').hidden = false;
      $('vStatus').textContent = 'Done. Download it now, because it is not saved.';
    } catch (err) {
      $('vStatus').textContent = 'Error: ' + err.message;
    }
    making = false;
  };
})();
