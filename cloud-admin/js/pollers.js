/**
 * App-level pollers and build/dirty chrome.
 *
 * Owns the compact status chip, the one-shot build status poller, the site URL
 * in the topbar and the global build trigger. Extracted from admin.js so the
 * entry point stays limited to auth, routing shell and i18n wiring.
 */
import { getToken, build, config as configApi } from '../src/api.js';
import { t } from './i18n.js?v=1';
import { state } from './state.js?v=1';
import { toast, modalConfirm } from './ui.js?v=1';

let dirtyPollTimer = null;
let buildPollTimer = null;
let buildRunning = false;
let currentBuildRun = null;
let dirtyInfo = null;
let lastBuildFailed = false;

/** Whether a site build is currently queued/running. */
export function isBuildRunning() {
  return buildRunning;
}

// ── Status chip ────────────────────────────
/**
 * The old full-width banner was replaced by one topbar chip. Priority:
 * running build > unbuilt changes > last build failed > hidden.
 */
function renderStatusChip() {
  const chip = document.getElementById('app-status');
  if (!chip) return;
  let kind = '';
  let text = '';
  if (buildRunning) {
    kind = 'building';
    const runLabel = currentBuildRun?.runNumber ? ' #' + currentBuildRun.runNumber : '';
    text = t('dirty.buildingChip') + runLabel;
  } else if (dirtyInfo?.count > 0) {
    kind = 'dirty';
    text = t('dirty.chip', { count: dirtyInfo.count });
  } else if (lastBuildFailed) {
    kind = 'failed';
    text = t('dirty.failedChip');
  }
  if (!kind) {
    chip.hidden = true;
    chip.removeAttribute('title');
    chip.removeAttribute('aria-label');
    return;
  }
  const label = document.getElementById('app-status-text');
  chip.hidden = false;
  chip.className = 'app-status app-status--' + kind;
  chip.title = text;
  chip.setAttribute('aria-label', text + ' — ' + t('nav.build'));
  if (label) label.textContent = text;
}

// The build nav link carries a fixed aria-label ("上线"/"Going live"), so a
// visible count badge inside it is text that the accessible name does not
// include (axe label-content-name-mismatch). Keep the label in sync with the
// badge and hide the count from assistive technology.
function setBuildBadge(count) {
  const badge = document.getElementById('nav-build-badge');
  const link = document.querySelector('a[data-page="build"]');
  if (badge) {
    if (count > 0) {
      badge.textContent = String(count);
      badge.style.display = '';
      badge.setAttribute('aria-hidden', 'true');
    } else {
      badge.textContent = '';
      badge.style.display = 'none';
    }
  }
  if (link) {
    const label = t('nav.build');
    link.setAttribute('aria-label', count > 0 ? `${label} — ${count}` : label);
  }
}

export function showDirtyBanner(count, last) {
  dirtyInfo = { count, last };
  renderStatusChip();
  setBuildBadge(count);
}

export function hideDirtyBanner() {
  dirtyInfo = null;
  renderStatusChip();
  setBuildBadge(0);
}

function showBuildingBanner(run) {
  buildRunning = true;
  currentBuildRun = run || null;
  renderStatusChip();
  setBuildBadge(0);
}

/** Clear every piece of global chrome (logout / auth expiry). */
export function resetStatusChrome() {
  dirtyInfo = null;
  lastBuildFailed = false;
  buildRunning = false;
  currentBuildRun = null;
  renderStatusChip();
  setBuildBadge(0);
}

/** Refresh the status chip from `/api/dirty` (also used by save handlers). */
export async function checkDirty() {
  const token = getToken();
  if (!token || state.authStatus !== 'ok') return;
  const API = window.__API_BASE__ || '/api';
  try {
    const resp = await fetch(API + '/dirty', { headers: { Authorization: 'Bearer ' + token } });
    if (!resp.ok) return;
    const dirty = await resp.json();
    if (buildRunning) {
      showBuildingBanner(currentBuildRun);
      return;
    }
    if (dirty.count > 0) showDirtyBanner(dirty.count, dirty.last);
    else hideDirtyBanner();
  } catch {
    /* keep the previous banner on transient failures */
  }
}

// ── Pollers ────────────────────────────────
export function startPollers() {
  stopPollers();
  checkDirty();
  pollBuildStatus();
  loadSiteUrl();
  dirtyPollTimer = setInterval(checkDirty, state.config.admin?.dirtyPollMs || 60000);
}

async function loadSiteUrl() {
  if (state.config.url) state.siteUrl = state.config.url;
  if (state.siteUrl) {
    const btn = document.getElementById('topbar-site-btn');
    if (btn) btn.href = state.siteUrl;
    window.dispatchEvent(new CustomEvent('mosaic:site-url'));
    return;
  }
  try {
    const cfg = await configApi.get({ signal: null });
    if (cfg.url) {
      state.siteUrl = cfg.url;
      state.mediaBase = cfg.mediaBase || state.mediaBase;
      const btn = document.getElementById('topbar-site-btn');
      if (btn) btn.href = cfg.url;
      window.dispatchEvent(new CustomEvent('mosaic:site-url'));
    }
  } catch {
    /* topbar link stays hidden on failure */
  }
}

export function stopPollers() {
  resetStatusChrome();
  if (dirtyPollTimer) {
    clearInterval(dirtyPollTimer);
    dirtyPollTimer = null;
  }
  if (buildPollTimer) {
    clearInterval(buildPollTimer);
    buildPollTimer = null;
  }
}

async function pollBuildStatus() {
  const dot = document.getElementById('topbar-build-dot');
  if (!dot) return;
  try {
    const status = await build.status({ signal: null }).catch(() => null);
    const running = !!(status && (status.status === 'in_progress' || status.status === 'queued'));
    buildRunning = running;
    currentBuildRun = running ? status : null;
    if (running) showBuildingBanner(status);
    else checkDirty();
    if (!status || !status.status || status.status === 'unknown') {
      dot.className = 'status-dot';
      dot.title = '';
      window.setBuildTriggerStates && window.setBuildTriggerStates(false);
      return;
    }
    if (status.status === 'in_progress' || status.status === 'queued') {
      dot.className = 'status-dot busy';
      dot.title = t('build.running') + ' #' + (status.runNumber || '');
      window.setBuildTriggerStates && window.setBuildTriggerStates(true);
    } else if (status.conclusion === 'success') {
      dot.className = 'status-dot ok';
      dot.title = t('build.success');
      lastBuildFailed = false;
      window.setBuildTriggerStates && window.setBuildTriggerStates(false);
    } else if (status.conclusion === 'failure') {
      dot.className = 'status-dot down';
      dot.title = t('build.failed');
      lastBuildFailed = true;
      window.setBuildTriggerStates && window.setBuildTriggerStates(false);
    } else {
      dot.className = 'status-dot';
      dot.title = '';
      window.setBuildTriggerStates && window.setBuildTriggerStates(false);
    }
    renderStatusChip();
  } catch {
    /* transient */
  } finally {
    if (getToken() && state.authStatus === 'ok') {
      clearTimeout(buildPollTimer);
      buildPollTimer = setTimeout(
        pollBuildStatus,
        document.hidden
          ? state.config.admin?.hiddenPollMs || 60000
          : buildRunning
            ? state.config.admin?.jobPollMs || 5000
            : state.config.admin?.idlePollMs || 30000,
      );
    }
  }
}

// ── Global build trigger ───────────────────
window.setBuildTriggerStates = (running) => {
  const building = t('build.building');
  document.querySelectorAll('[data-build-trigger]').forEach((btn) => {
    if (running) {
      if (btn.dataset.restore === undefined) btn.dataset.restore = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<span class="btn-spinner"></span> ' + building;
    } else {
      btn.disabled = false;
      if (btn.dataset.restore !== undefined) {
        btn.innerHTML = btn.dataset.restore;
        delete btn.dataset.restore;
      }
    }
  });
  const topbarBtn = document.getElementById('topbar-build-btn');
  if (topbarBtn) {
    if (running) {
      if (topbarBtn.dataset.restore === undefined) topbarBtn.dataset.restore = topbarBtn.innerHTML;
      topbarBtn.disabled = true;
      topbarBtn.innerHTML = '<span class="btn-spinner"></span>';
    } else {
      topbarBtn.disabled = false;
      if (topbarBtn.dataset.restore !== undefined) {
        topbarBtn.innerHTML = topbarBtn.dataset.restore;
        delete topbarBtn.dataset.restore;
      }
    }
  }
  const dot = document.getElementById('topbar-build-dot');
  if (dot) dot.className = 'status-dot' + (running ? ' busy' : '');
};

window.doTriggerBuild = () => {
  modalConfirm(t('build.triggerConfirmTitle'), t('build.triggerConfirmBody'), triggerBuild, { danger: false });
};

async function triggerBuild() {
  const loading = t('common.loading');
  document.querySelectorAll('[data-build-trigger]').forEach((btn) => {
    if (btn.dataset.restore === undefined) btn.dataset.restore = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="btn-spinner"></span> ' + loading;
  });
  const topbarBtn = document.getElementById('topbar-build-btn');
  if (topbarBtn) {
    if (topbarBtn.dataset.restore === undefined) topbarBtn.dataset.restore = topbarBtn.innerHTML;
    topbarBtn.disabled = true;
    topbarBtn.innerHTML = '<span class="btn-spinner"></span>';
  }
  try {
    const result = await build.trigger();
    lastBuildFailed = false;
    hideDirtyBanner();
    toast(t('build.triggered', { method: result.method || 'push' }), 'success', 5000);
    if (result.wfError) toast(t('build.fallbackUsed', { error: result.wfError }), 'info', 6000);
    window.setBuildTriggerStates(true);
    if (location.hash !== '#build') location.hash = 'build';
    pollBuildStatus();
  } catch (error) {
    const message = error.message || '';
    if (message.includes('already in progress') || message.includes('BUILD_RUNNING')) {
      toast(t('build.alreadyRunning'), 'info', 5000);
      window.setBuildTriggerStates(true);
      if (location.hash !== '#build') location.hash = 'build';
    } else {
      toast(t('build.triggerFailed') + ': ' + message, 'error', 8000, {
        label: t('common.retry'),
        onClick: () => window.doTriggerBuild(),
      });
      window.setBuildTriggerStates(false);
    }
  }
}

// Exposed for the inline dirty-banner CTA and page modules.
window.checkDirty = checkDirty;
