'use strict';

const FREE_LIMIT = 10;

const DEFAULT_PROMPTS = [
  { id: '1', title: 'Summarize',            content: 'Please summarize the following in 3 bullet points:\n\n' },
  { id: '2', title: 'Translate to Japanese', content: 'Translate the following to Japanese:\n\n' },
  { id: '3', title: 'Fix grammar',           content: 'Please fix the grammar and improve the following text:\n\n' },
  { id: '4', title: 'Explain code',          content: 'Explain the following code step by step:\n\n' },
  { id: '5', title: 'Write email',           content: 'Write a professional email to {{recipient}} about {{topic}}:\n\n' },
];

let prompts = [];
let editingId = null;
let proActive = false;
let promptsLoaded = false; // プロンプト読み込み前に一覧を描くと「空」が一瞬出るため

// ---- Logger ----
// console を直接使わず、ここを経由する（接頭辞を付けて拡張のログだと分かるようにする）
const logger = {
  info: (...args) => console.info('[AIPrompter]', ...args),
  warn: (...args) => console.warn('[AIPrompter]', ...args),
  error: (...args) => console.error('[AIPrompter]', ...args)
};

// ---- Pro / License ----
// 判定は src/licensing/license.js（license-api + Stripe）に任せる。ここは表示と操作だけ。

/** 保存済みの状態から Pro かどうかを読む（通信しない） */
function loadProStatus(cb) {
  AIPrompterLicense.getStatus()
    .then(status => {
      proActive = status.isPro;
      cb(proActive);
    })
    .catch(err => {
      logger.error('ライセンス状態の読み込みに失敗しました', err);
      proActive = false;
      cb(false);
    });
}

/** 最後の検証から 24 時間たっていれば裏で再検証し、結果が変わったら描画し直す */
function revalidateInBackground() {
  AIPrompterLicense.revalidateIfNeeded(false)
    .then(status => {
      if (status.isPro !== proActive) {
        proActive = status.isPro;
        if (promptsLoaded) renderAll(proActive);
      }
    })
    .catch(err => logger.warn('ライセンスの再検証に失敗しました', err));
}

// ---- Storage ----
function loadPrompts() {
  chrome.storage.local.get(['prompts'], result => {
    prompts = result.prompts || DEFAULT_PROMPTS;
    // 旧版のWrite emailを変数付きに自動更新
    let updated = false;
    prompts = prompts.map(p => {
      if (p.id === '5' && !p.content.includes('{{')) {
        updated = true;
        return { ...p, content: 'Write a professional email to {{recipient}} about {{topic}}:\n\n' };
      }
      return p;
    });
    if (updated) savePrompts();
    promptsLoaded = true;
    loadProStatus(isPro => renderAll(isPro));
  });
}

function savePrompts() {
  chrome.storage.local.set({ prompts });
}

// ---- Variable detection ----
function parseVariables(content) {
  const matches = [...content.matchAll(/\{\{([^}]+)\}\}/g)];
  return [...new Set(matches.map(m => m[1].trim()))];
}

// ---- Render ----
function renderAll(isPro) {
  renderList(isPro);
  updateProUI(isPro);
}

function updateProUI(isPro) {
  document.getElementById('pro-badge').classList.toggle('hidden', !isPro);

  const count = prompts.length;
  const bar = document.getElementById('upgrade-bar');
  const msg = document.getElementById('upgrade-msg');

  if (!isPro) {
    if (count >= FREE_LIMIT) {
      msg.textContent = `Limit reached (${count}/${FREE_LIMIT})`;
      bar.classList.remove('hidden');
    } else if (count >= FREE_LIMIT - 2) {
      msg.textContent = `${FREE_LIMIT - count} free slot${FREE_LIMIT - count === 1 ? '' : 's'} remaining`;
      bar.classList.remove('hidden');
    } else {
      bar.classList.add('hidden');
    }
  } else {
    bar.classList.add('hidden');
  }
}

function renderList(isPro) {
  const list = document.getElementById('prompt-list');
  if (prompts.length === 0) {
    list.innerHTML = '<p class="empty">No prompts yet.<br>Click + New to add one.</p>';
    return;
  }
  list.innerHTML = prompts.map(p => {
    const vars = parseVariables(p.content);
    const varBadge = vars.length ? `<span class="var-badge">${vars.map(v => `{{${v}}}`).join(' ')}</span>` : '';
    return `
      <div class="prompt-item" data-id="${p.id}">
        <div class="prompt-title-row">
          <span class="prompt-title">${esc(p.title)}</span>
          ${varBadge}
        </div>
        <div class="prompt-preview">${esc(p.content.slice(0, 60))}${p.content.length > 60 ? '…' : ''}</div>
      </div>
    `;
  }).join('');

  list.querySelectorAll('.prompt-item').forEach(item => {
    item.addEventListener('click', () => openEditor(item.dataset.id));
  });
}

// ---- Views ----
function showView(view) {
  ['list-view', 'edit-view', 'settings-view'].forEach(id => {
    document.getElementById(id).classList.toggle('hidden', id !== view + '-view');
  });
}

// ---- Edit ----
function openEditor(id) {
  editingId = id || null;
  const p = id ? prompts.find(x => x.id === id) : null;

  document.getElementById('title-input').value   = p?.title   || '';
  document.getElementById('content-input').value = p?.content || '';
  document.getElementById('edit-title-label').textContent = id ? 'Edit Prompt' : 'New Prompt';
  document.getElementById('delete-btn').classList.toggle('hidden', !id);
  updateVarPreview(p?.content || '');

  showView('edit');
  document.getElementById('title-input').focus();
}

function updateVarPreview(content) {
  const vars = parseVariables(content);
  const preview = document.getElementById('var-preview');
  if (vars.length) {
    preview.innerHTML = '🔧 Variables: ' + vars.map(v => `<code>{{${esc(v)}}}</code>`).join(', ');
    preview.classList.remove('hidden');
  } else {
    preview.classList.add('hidden');
  }
}

document.getElementById('content-input').addEventListener('input', e => {
  updateVarPreview(e.target.value);
});

// ---- Settings ----
function showLicenseMsg(text, kind) {
  const msg = document.getElementById('license-msg');
  msg.textContent = text;
  msg.className = `license-msg ${kind}`;
  msg.classList.remove('hidden');
}

function maskKey(key) {
  if (!key) return '';
  return key.length <= 10 ? key : `${key.slice(0, 6)}…${key.slice(-4)}`;
}

/** 設定画面のライセンス表示を、保存済みの状態から描き直す */
async function renderLicenseSection() {
  let info;
  try {
    info = await AIPrompterLicense.getLicenseInfo();
  } catch (err) {
    logger.error('ライセンス情報の読み込みに失敗しました', err);
    info = { isPro: false, licenseKey: '', reason: 'no_key' };
  }
  proActive = info.isPro;
  const hasKey = !!info.licenseKey;

  document.getElementById('free-status').classList.toggle('hidden', info.isPro);
  document.getElementById('pro-status').classList.toggle('hidden', !info.isPro);
  document.getElementById('pro-key').textContent = hasKey ? `Key: ${maskKey(info.licenseKey)}` : '';
  // キーが無効になった（返金など）ときは、別のキーを入れられるよう入力欄も出す
  document.getElementById('license-section').classList.toggle('hidden', info.isPro);
  document.getElementById('deactivate-section').classList.toggle('hidden', !hasKey);

  const notice = document.getElementById('license-notice');
  if (hasKey && !info.isPro) {
    notice.textContent = info.reason === 'offline_too_long'
      ? 'Could not verify your license for over 7 days. Connect to the internet and reopen this popup.'
      : 'Your license key is no longer active (e.g. refunded). Enter a valid key to use Pro.';
    notice.classList.remove('hidden');
  } else {
    notice.classList.add('hidden');
  }

  const getPro = document.getElementById('get-pro-link');
  const checkoutUrl = AIPrompterLicense.getCheckoutUrl('pro');
  const hasCheckout = /^https:\/\//.test(checkoutUrl);
  getPro.classList.toggle('hidden', info.isPro || !hasCheckout);
  if (hasCheckout) getPro.href = checkoutUrl;
}

function openSettings() {
  document.getElementById('license-input').value = '';
  document.getElementById('license-msg').classList.add('hidden');
  renderLicenseSection().finally(() => showView('settings'));
}

document.getElementById('settings-btn').addEventListener('click', openSettings);
document.getElementById('settings-back-btn').addEventListener('click', () => {
  loadProStatus(isPro => renderAll(isPro));
  showView('list');
});

document.getElementById('upgrade-btn').addEventListener('click', openSettings);

document.getElementById('activate-btn').addEventListener('click', async () => {
  const key = document.getElementById('license-input').value.trim();
  const btn = document.getElementById('activate-btn');

  if (!key) {
    showLicenseMsg('✗ Please enter your license key.', 'error');
    return;
  }

  btn.textContent = 'Verifying...';
  btn.disabled = true;
  document.getElementById('license-msg').classList.add('hidden');

  let result;
  try {
    result = await AIPrompterLicense.activate(key);
  } catch (err) {
    logger.error('ライセンスの有効化に失敗しました', err);
    result = { activated: false, error: 'Something went wrong. Please try again.' };
  } finally {
    btn.textContent = 'Activate';
    btn.disabled = false;
  }

  if (!result.activated) {
    showLicenseMsg(`✗ ${result.error || 'Invalid license key.'}`, 'error');
    return;
  }

  document.getElementById('license-input').value = '';
  await renderLicenseSection();
  showLicenseMsg('✓ Pro activated! Enjoy unlimited prompts.', 'success');
});

document.getElementById('deactivate-btn').addEventListener('click', async () => {
  if (!confirm('Remove the Pro license from this browser? You can activate it again later.')) return;
  const btn = document.getElementById('deactivate-btn');
  btn.disabled = true;
  try {
    const result = await AIPrompterLicense.deactivate();
    if (!result.deactivated) {
      showLicenseMsg(`✗ ${result.error || 'Could not remove the license.'}`, 'error');
      return;
    }
    await renderLicenseSection();
    showLicenseMsg('License removed from this browser.', 'success');
  } catch (err) {
    logger.error('ライセンスの解除に失敗しました', err);
    showLicenseMsg('✗ Something went wrong. Please try again.', 'error');
  } finally {
    btn.disabled = false;
  }
});

// ---- Add / Save ----
document.getElementById('add-btn').addEventListener('click', () => {
  if (!proActive && prompts.length >= FREE_LIMIT) {
    openSettings();
    return;
  }
  openEditor(null);
});

document.getElementById('back-btn').addEventListener('click', () => showView('list'));

document.getElementById('save-btn').addEventListener('click', () => {
  const title   = document.getElementById('title-input').value.trim();
  const content = document.getElementById('content-input').value.trim();
  if (!title || !content) {
    document.getElementById(title ? 'content-input' : 'title-input').focus();
    return;
  }
  if (!proActive && !editingId && prompts.length >= FREE_LIMIT) {
    openSettings();
    return;
  }
  if (editingId) {
    const idx = prompts.findIndex(p => p.id === editingId);
    if (idx >= 0) prompts[idx] = { ...prompts[idx], title, content };
  } else {
    prompts.push({ id: generateId(), title, content });
  }
  savePrompts();
  loadProStatus(isPro => renderAll(isPro));
  showView('list');
});

document.getElementById('delete-btn').addEventListener('click', () => {
  if (!editingId || !confirm('Delete this prompt?')) return;
  prompts = prompts.filter(p => p.id !== editingId);
  savePrompts();
  loadProStatus(isPro => renderAll(isPro));
  showView('list');
});

// ---- Utils ----
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function esc(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ほかの画面で状態が変わったら（有効化・返金の検出など）描画し直す
AIPrompterLicense.onChange(status => {
  proActive = status.isPro;
  if (promptsLoaded) renderAll(proActive);
});

loadPrompts();
revalidateInBackground();
