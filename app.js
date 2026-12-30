  const $ = id => document.getElementById(id);
  let chatId = null;
  let busy = false;

  // A random ID per browser keeps each visitor's chats separate (this is not a login)
  let userId;
  try { userId = localStorage.getItem('uid'); } catch (e) {}
  if (!userId) {
    userId = Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    try { localStorage.setItem('uid', userId); } catch (e) {}
  }

  // Calls the Apps Script backend. A plain string body avoids a CORS preflight.
  async function server(action, ...args) {
    let code = '';
    try { code = localStorage.getItem('code') || ''; } catch (e) {}
    if (!code) {
      code = prompt('Enter the access code') || '';
      try { localStorage.setItem('code', code); } catch (e) {}
    }
    const res = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ action, args, code }) });
    const data = await res.json();
    if (!data.ok) {
      if (data.error === 'Wrong access code.') try { localStorage.removeItem('code'); } catch (e) {}
      throw new Error(data.error);
    }
    return data.result;
  }

  let chats = [];
  let history = [];

  let pending = [];

  function drawPending() {
    $('pending').replaceChildren(...pending.map((f, i) => {
      const chip = button(f.name + ' ✕', () => { pending.splice(i, 1); drawPending(); });
      chip.title = 'Remove';
      if (f.mime.startsWith('image/')) {
        const img = document.createElement('img');
        img.src = 'data:' + f.mime + ';base64,' + f.data;
        img.alt = '';
        chip.prepend(img);
      }
      return chip;
    }));
  }

  function addFiles(list) {
    Array.from(list).forEach(file => {
      let mime = file.type;
      if (!/^(image\/(png|jpeg|webp)|application\/pdf)$/.test(mime)) {
        if (!/\.(txt|csv|md|json|js|gs|py|html|css)$/i.test(file.name)) return alert('Unsupported file: ' + file.name);
        mime = 'text/plain';
      }
      if (file.size > 4 * 1024 * 1024) return alert(file.name + ' is larger than 4 MB.');
      const reader = new FileReader();
      reader.onload = () => {
        if (pending.length >= 10) return alert('Attach up to 10 files.');
        const total = pending.reduce((n, f) => n + f.data.length * 0.75, file.size);
        if (total > 12 * 1024 * 1024) return alert('Files are over 12 MB in total.');
        pending.push({ name: file.name, mime: mime, data: reader.result.split(',')[1] });
        drawPending();
      };
      reader.readAsDataURL(file);
    });
  }

  function label(text, names) {
    return names && names.length ? text + '\n📎 ' + names.join(', ') : text;
  }

  function button(label, onClick) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = onClick;
    return b;
  }

  // AI text is formatted as Markdown, then sanitised before display
  function addMessage(role, text) {
    const div = document.createElement('div');
    div.className = 'msg ' + role;
    if (role === 'model') {
      div.innerHTML = DOMPurify.sanitize(marked.parse(text), { FORBID_TAGS: ['img', 'style', 'form'] });
      div.querySelectorAll('a').forEach(a => { a.target = '_blank'; a.rel = 'noopener'; });
    } else {
      div.textContent = text;
    }
    $('messages').appendChild(div);
    $('messages').scrollTop = $('messages').scrollHeight;
    return div;
  }

  function render() {
    $('messages').replaceChildren();
    if (!history.length) {
      const w = addMessage('welcome', '');
      w.textContent = 'How can I help you today?';
      w.appendChild(document.createElement('br'));
      ['Draft a polite email', 'Explain a topic simply', 'Help me debug code'].forEach(t =>
        w.appendChild(button(t, () => { $('input').value = t + ': '; $('input').focus(); })));
    }
    history.forEach((m, i) => {
      const div = addMessage(m.role, label(m.content, m.files));
      if (m.role !== 'model') return;
      const tools = document.createElement('div');
      tools.className = 'tools';
      const copy = button('Copy', () => navigator.clipboard.writeText(m.content)
        .then(() => copy.textContent = 'Copied', () => copy.textContent = 'Copy failed'));
      tools.appendChild(copy);
      if (i === history.length - 1) tools.appendChild(button('Regenerate', regen));
      div.appendChild(tools);
    });
    $('messages').scrollTop = $('messages').scrollHeight;
  }

  function showError(err) {
    addMessage('error', 'Error: ' + err.message);
  }

  function setBusy(value) {
    busy = value;
    document.querySelectorAll('button').forEach(b => b.disabled = value);
  }

  function drawChats() {
    const q = $('search').value.toLowerCase();
    $('chatList').replaceChildren(...chats.filter(c => c.title.toLowerCase().includes(q)).map(c => {
      const row = document.createElement('div');
      row.className = 'row' + (c.id === chatId ? ' active' : '');
      const del = button('✕', () => removeChat(c.id));
      del.title = 'Delete chat';
      row.append(button(c.title, () => openChat(c.id)), del);
      return row;
    }));
  }

  async function loadChats() {
    chats = await server('listChats', userId);
    drawChats();
  }

  // Runs one server task at a time
  async function run(task) {
    if (busy) return;
    setBusy(true);
    try { await task(); } catch (err) { showError(err); }
    setBusy(false);
  }

  function openChat(id) {
    run(async () => {
      history = await server('getMessages', userId, id);
      chatId = id;
      $('side').classList.remove('open');
      render();
      drawChats();
    });
  }

  function removeChat(id) {
    if (busy || !confirm('Delete this chat permanently?')) return;
    run(async () => {
      await server('deleteChat', userId, id);
      if (id === chatId) newChat();
      await loadChats();
    });
  }

  function send() {
    let text = $('input').value.trim();
    if (!text && !pending.length) return;
    run(async () => {
      const files = pending;
      const names = files.map(f => f.name);
      text = text || 'Describe the attached file(s).';
      pending = [];
      drawPending();
      $('input').value = '';
      if (!history.length) $('messages').replaceChildren();
      addMessage('user', label(text, names));
      addMessage('model', 'Thinking…');
      try {
        const result = await server('sendMessage', userId, chatId, text, $('style').value, files);
        chatId = result.chatId;
        history.push({ role: 'user', content: text, files: names }, { role: 'model', content: result.reply });
        render();
      } catch (err) {
        render();
        $('input').value = text;
        pending = files;
        drawPending();
        throw err;
      }
      await loadChats();
    });
  }

  function regen() {
    run(async () => {
      const result = await server('regenerate', userId, chatId, $('style').value);
      history[history.length - 1].content = result.reply;
      render();
    });
  }

  function newChat() {
    chatId = null;
    history = [];
    $('side').classList.remove('open');
    render();
    drawChats();
  }

  $('send').onclick = send;
  $('attach').onclick = () => $('file').click();
  $('file').onchange = () => { addFiles($('file').files); $('file').value = ''; };
  $('input').onpaste = e => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } };
  document.ondragover = e => e.preventDefault();
  document.ondrop = e => { e.preventDefault(); addFiles(e.dataTransfer.files); };
  $('input').onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
  };
  $('newChat').onclick = () => { if (!busy) newChat(); };
  $('search').oninput = drawChats;
  $('menu').onclick = () => $('side').classList.toggle('open');
  $('theme').onclick = () => {
    const dark = document.body.classList.toggle('dark');
    try { localStorage.setItem('dark', dark ? '1' : ''); } catch (e) {}
  };
  $('export').onclick = () => {
    if (!history.length) return;
    const text = history.map(m => (m.role === 'user' ? 'You: ' : 'AI: ') + m.content).join('\n\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = 'chat.txt';
    a.click();
  };
  try { if (localStorage.getItem('dark')) document.body.classList.add('dark'); } catch (e) {}
  newChat();
  loadChats().catch(showError);
