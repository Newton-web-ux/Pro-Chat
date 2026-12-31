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
    'Write email': 'Write a professional email about:'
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
    [['en-IN', 'English'], ['hi-IN', 'Hindi'], ['bn-IN', 'Bengali'], ['ta-IN', 'Tamil'], ['te-IN', 'Telugu'],
      ['mr-IN', 'Marathi'], ['gu-IN', 'Gujarati'], ['kn-IN', 'Kannada'], ['ml-IN', 'Malayalam'], ['pa-IN', 'Punjabi'],
      ['ur-IN', 'Urdu'], ['ar-SA', 'Arabic'], ['es-ES', 'Spanish'], ['fr-FR', 'French'], ['de-DE', 'German'], ['ja-JP', 'Japanese']]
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

// ===== Tools panel =====
(() => {
  const make = (tag, text, parent, onClick) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (onClick) el.onclick = onClick;
    if (parent) parent.appendChild(el);
    return el;
  };
  const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (e) { return fallback; } };
  const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} };

  const css = document.createElement('style');
  css.textContent = `
    dialog { margin:auto; width:min(520px, 92vw); max-height:85vh; padding:20px; border:1px solid var(--line); border-radius:16px; background:var(--card); color:var(--text); }
    dialog::backdrop { background:#0009; }
    dialog h3 { font-size:13px; margin:16px 0 8px; opacity:.7; }
    .grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(140px, 1fr)); gap:8px; }
    .hit { outline:2px solid #f59e0b; outline-offset:3px; }
    @media (min-width:701px) { body.focus aside { display:none; } }`;
  document.head.appendChild(css);

  const dialog = make('dialog', '', document.body);
  make('button', 'Close', dialog, () => dialog.close()).style.float = 'right';
  make('strong', 'Tools', dialog);
  const section = title => {
    make('h3', title, dialog);
    const grid = make('div', '', dialog);
    grid.className = 'grid';
    return grid;
  };
  const tool = (grid, name, action) => make('button', name, grid, () => { dialog.close(); action(); });
  make('button', '⚙ Tools', document.querySelector('header'), () => { drawSaved(); dialog.showModal(); });

  const fill = text => { $('input').value = text; $('input').dispatchEvent(new Event('input')); $('input').focus(); };

  const write = section('Writing and study');
  Object.entries({
    'Simplify': 'Explain this in simple words:',
    'Make shorter': 'Make this shorter:',
    'Expand': 'Expand this with more detail:',
    'Key points': 'List the key points of:',
    'Make a quiz': 'Create a 5-question quiz with answers about:',
    'Study plan': 'Make a study plan for:',
    'Résumé help': 'Improve this résumé text:',
    'Social post': 'Write a social media post about:'
  }).forEach(([name, prompt]) => tool(write, name, () => fill(prompt + '\n' + $('input').value)));

  const chat = section('This chat');
  const download = (name, text) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = name;
    a.click();
  };
  tool(chat, 'Find in chat', () => {
    const word = (prompt('Find which word?') || '').toLowerCase();
    const items = [...$('messages').querySelectorAll('.msg')];
    items.forEach(el => el.classList.remove('hit'));
    if (!word) return;
    const hits = items.filter(el => el.textContent.toLowerCase().includes(word));
    hits.forEach(el => el.classList.add('hit'));
    if (hits[0]) hits[0].scrollIntoView({ behavior: 'smooth' }); else alert('Not found.');
  });
  tool(chat, 'Save as Markdown', () => {
    if (!history.length) return alert('This chat is empty.');
    download('chat.md', history.map(m => '## ' + (m.role === 'user' ? 'You' : 'AI') + '\n\n' + m.content).join('\n\n'));
  });
  tool(chat, 'Download code', () => {
    const blocks = history.flatMap(m => [...m.content.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map(x => x[1]));
    if (!blocks.length) return alert('No code in this chat.');
    download('code.txt', blocks.join('\n\n'));
  });
  tool(chat, 'Statistics', () => {
    const words = history.reduce((n, m) => n + m.content.split(/\s+/).filter(Boolean).length, 0);
    alert('Messages: ' + history.length + '\nWords: ' + words);
  });

  const saved = section('My saved prompts');
  function drawSaved() {
    const list = load('prompts', []);
    saved.replaceChildren();
    make('button', '+ Save typed text', saved, () => {
      const text = $('input').value.trim();
      if (!text) return alert('Type a prompt in the message box first.');
      store('prompts', [...list, text].slice(-12));
      drawSaved();
    });
    list.forEach(text => tool(saved, text.slice(0, 24), () => fill(text)));
    if (list.length) make('button', 'Clear saved', saved, () => { store('prompts', []); drawSaved(); });
  }

  const look = section('Appearance');
  const accent = color => { document.body.style.setProperty('--accent', color); store('accent', color); };
  [['Indigo', '#4f46e5'], ['Teal', '#0f766e'], ['Rose', '#be123c']].forEach(([name, color]) => tool(look, name, () => accent(color)));
  tool(look, 'Focus mode', () => document.body.classList.toggle('focus'));
  if (load('accent', '')) accent(load('accent', ''));
})();

// ===== More languages =====
(() => {
  const pick = document.createElement('select');
  pick.setAttribute('aria-label', 'Translate to');
  ['Translate to…', 'English', 'Hindi', 'Bengali', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam',
    'Punjabi', 'Odia', 'Assamese', 'Urdu', 'Nepali', 'Arabic', 'Spanish', 'French', 'German', 'Japanese', 'Chinese']
    .forEach(name => pick.add(new Option(name)));
  pick.onchange = () => {
    $('input').value = 'Translate into ' + pick.value + ':\n' + $('input').value;
    $('input').dispatchEvent(new Event('input'));
    $('input').focus();
    pick.selectedIndex = 0;
  };
  $('toolbar').prepend(pick);

  // Right-to-left languages such as Urdu and Arabic display correctly
  $('input').dir = 'auto';
  const setDirection = () => $('messages').querySelectorAll('.msg').forEach(el => el.dir = 'auto');
  new MutationObserver(setDirection).observe($('messages'), { childList: true });
  setDirection();
})();

// ===== Phonetic typing (unofficial Google Input Tools endpoint; may stop working) =====
(() => {
  const input = $('input');
  const pick = document.createElement('select');
  pick.setAttribute('aria-label', 'Typing language');
  pick.add(new Option('⌨ English', ''));
  [['hi', 'Hindi'], ['bn', 'Bengali'], ['ta', 'Tamil'], ['te', 'Telugu'], ['mr', 'Marathi'], ['gu', 'Gujarati'],
    ['kn', 'Kannada'], ['ml', 'Malayalam'], ['pa', 'Punjabi'], ['or', 'Odia'], ['ur', 'Urdu'], ['ne', 'Nepali'], ['ar', 'Arabic']]
    .forEach(([code, name]) => pick.add(new Option('⌨ ' + name, code)));
  $('toolbar').prepend(pick);
  pick.onchange = () => input.focus();

  input.addEventListener('input', async e => {
    if (!pick.value || e.data !== ' ') return; // convert a word after Space
    const end = input.selectionStart - 1;
    const match = input.value.slice(0, end).match(/[A-Za-z]+$/);
    if (!match) return;
    const word = match[0];
    const start = end - word.length;
    try {
      const res = await fetch('https://inputtools.google.com/request?num=1&itc=' + pick.value +
        '-t-i0-und&text=' + encodeURIComponent(word));
      const data = await res.json();
      const result = data[0] === 'SUCCESS' && data[1][0][1][0];
      // Skip if the text changed while waiting
      if (!result || input.value.slice(start, end) !== word) return;
      const cursor = input.selectionStart + result.length - word.length;
      input.setRangeText(result, start, end);
      input.setSelectionRange(cursor, cursor);
    } catch (err) {
      console.warn('Phonetic typing unavailable', err);
    }
  });
})();
