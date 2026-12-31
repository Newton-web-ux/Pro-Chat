// Add-on tools and styling. Load after app.js (uses its $, history, send and newChat).
(() => {
  const css = document.createElement('style');
  css.textContent = `
    body { font-family: Inter, "Segoe UI", system-ui, sans-serif; }
    header { align-items:center; }
    .brand { margin-right:auto; font-weight:700; }
    button, select, input, textarea { transition:border-color .15s, filter .15s; }
    button:hover:not(:disabled) { filter:brightness(1.1); border-color:var(--accent); }
    :focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
    #toolbar { display:flex; gap:6px; overflow-x:auto; padding:8px max(16px, calc(50% - 380px)) 0; border-top:1px solid var(--line); }
    #toolbar > * { flex-shrink:0; font-size:13px; padding:4px 12px; border-radius:20px; }
    #messages { font-size:var(--chat-size, 15px); }
    pre { position:relative; padding-top:40px; }
    pre button { position:absolute; top:6px; right:6px; font-size:12px; padding:1px 10px; color:#fff; background:#ffffff1f; }
    #count { align-self:center; font-size:12px; opacity:.6; }
    @media (max-width:700px) { .brand { display:none; } header { overflow-x:auto; } }
    @media print {
      aside, header, #toolbar, #pending, .composer, .tools, pre button { display:none !important; }
      body, main, #messages { display:block; height:auto; overflow:visible; }
    }`;
  document.head.appendChild(css);

  const make = (tag, text, parent, onClick) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (onClick) el.onclick = onClick;
    if (parent) parent.appendChild(el);
    return el;
  };

  const header = document.querySelector('header');
  const brand = make('span', 'Mini ChatGPT');
  brand.className = 'brand';
  $('menu').after(brand);

  const bar = make('div', '');
  bar.id = 'toolbar';
  $('pending').before(bar);

  const input = $('input');
  const grow = () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight + 2, 160) + 'px';
    count.textContent = input.value ? input.value.length + ' / 8000' : '';
  };

  // Writing tools: put an instruction in front of whatever is typed
  const tools = {
    'Summarize': 'Summarize this:',
    'Fix grammar': 'Correct the grammar and spelling:',
    'Explain code': 'Explain this code step by step:',
    'Write email': 'Write a professional email about:',
    'To English': 'Translate into English:',
    'To Hindi': 'Translate into Hindi:',
    'To Bengali': 'Translate into Bengali:'
  };
  Object.entries(tools).forEach(([name, prompt]) => make('button', name, bar, () => {
    input.value = prompt + '\n' + input.value;
    input.focus();
    grow();
  }));

  // Voice typing (only where the browser supports it)
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Speech) {
    const lang = make('select', '', bar);
    lang.setAttribute('aria-label', 'Voice language');
    [['en-IN', 'English'], ['hi-IN', 'Hindi'], ['bn-IN', 'Bengali']]
      .forEach(([value, name]) => { make('option', name, lang).value = value; });
    let listening = null;
    const mic = make('button', '🎤 Speak', bar, () => {
      if (listening) return listening.stop();
      listening = new Speech();
      listening.lang = lang.value;
      listening.onresult = e => { input.value += (input.value ? ' ' : '') + e.results[0][0].transcript; grow(); };
      listening.onerror = e => alert('Voice input failed: ' + e.error);
      listening.onend = () => { listening = null; mic.textContent = '🎤 Speak'; };
      listening.start();
      mic.textContent = '⏹ Stop';
    });
  }
  const count = make('span', '', bar);
  count.id = 'count';

  // Header tools
  let size = 15;
  const resize = step => {
    size = Math.min(20, Math.max(13, size + step));
    $('messages').style.setProperty('--chat-size', size + 'px');
  };
  make('button', 'A−', header, () => resize(-1)).title = 'Smaller text';
  make('button', 'A+', header, () => resize(1)).title = 'Larger text';
  make('button', 'PDF', header, () => window.print()).title = 'Print or save as PDF';

  // Add "Copy code" and "Read aloud" to new messages
  const decorate = () => {
    $('messages').querySelectorAll('pre:not([data-ready])').forEach(pre => {
      pre.dataset.ready = '1';
      const code = pre.textContent;
      const b = make('button', 'Copy code', pre, () =>
        navigator.clipboard.writeText(code).then(() => b.textContent = 'Copied'));
    });
    if (!window.speechSynthesis) return;
    $('messages').querySelectorAll('.tools:not([data-ready])').forEach(row => {
      row.dataset.ready = '1';
      make('button', 'Read aloud', row, () => {
        if (speechSynthesis.speaking) return speechSynthesis.cancel();
        const copy = row.parentElement.cloneNode(true);
        copy.querySelectorAll('.tools, pre').forEach(el => el.remove());
        speechSynthesis.speak(new SpeechSynthesisUtterance(copy.textContent));
      });
    });
  };
  new MutationObserver(() => { decorate(); grow(); }).observe($('messages'), { childList: true, subtree: true });

  input.addEventListener('input', grow);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && window.speechSynthesis) speechSynthesis.cancel();
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
    e.preventDefault();
    $('side').classList.add('open');
    $('search').focus();
  });
  decorate();
})();
