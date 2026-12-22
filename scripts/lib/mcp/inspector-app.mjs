/**
 * Self-contained SEP-1865 MCP App HTML inspector served at `ui://roblox-optimum/inspector.html`
 * with Antigravity `aux_pane` support, host theme variables, and `ui/initialize` handshake.
 */

import { VERSION } from "../core/project.mjs";

export const INSPECTOR_UI_URI = "ui://roblox-optimum/inspector.html";
export const INSPECTOR_MIME_TYPE = "text/html;profile=mcp-app";

export const INSPECTOR_RESOURCE_META = {
  ui: {
    prefersBorder: false,
  },
};

export const GET_STANDARDS_UI_META = {
  ui: {
    resourceUri: INSPECTOR_UI_URI,
  },
  "openai/outputTemplate": INSPECTOR_UI_URI,
  "com.google.antigravity/ui": {
    entrypoints: [
      {
        type: "aux_pane",
        title: "Roblox Optimum",
      },
      {
        type: "global",
        title: "Roblox Optimum",
      },
    ],
  },
};

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Generates the single-file inline HTML/CSS/JS inspector under its own default-src 'none' CSP.
 */
export function renderInspectorHtml(version = VERSION) {
  const safeVersion = escapeHtml(version);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Roblox Optimum Inspector</title>
<style>
  :root {
    color-scheme: light dark;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 14px;
    background: var(--color-background-primary, #ffffff);
    color: var(--color-text-primary, #1f1f1f);
    font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
    font-size: 13px;
    line-height: 1.45;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 10px;
    margin-bottom: 12px;
    border-bottom: 1px solid var(--color-border-primary, #e2e4e8);
  }
  h1 { margin: 0; font-size: 15px; font-weight: 600; }
  .badge {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--color-background-secondary, #f3f4f6);
    color: var(--color-text-secondary, #555e6b);
    border: 1px solid var(--color-border-primary, #e2e4e8);
  }
  .tabs {
    display: flex;
    gap: 6px;
    margin-bottom: 12px;
    flex-wrap: wrap;
  }
  .tab {
    padding: 5px 10px;
    border-radius: 6px;
    border: 1px solid var(--color-border-primary, #d5d8de);
    background: var(--color-background-secondary, #f6f7f9);
    color: var(--color-text-primary, #1f1f1f);
    cursor: pointer;
    font: inherit;
  }
  .tab[aria-selected="true"] {
    outline: 2px solid var(--color-ring-primary, #2563eb);
    font-weight: 600;
  }
  .panel {
    display: none;
    background: var(--color-background-secondary, #f8f9fb);
    border: 1px solid var(--color-border-primary, #e2e4e8);
    border-radius: 8px;
    padding: 12px;
  }
  .panel.active { display: block; }
  pre {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
  }
  .row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid var(--color-border-primary, #e2e4e8);
  }
  .row:last-child { border-bottom: 0; }
  .muted { color: var(--color-text-secondary, #5f6672); }
  textarea, input[type="text"], select {
    width: 100%;
    padding: 6px 8px;
    margin-bottom: 8px;
    border-radius: 6px;
    border: 1px solid var(--color-border-primary, #d5d8de);
    background: var(--color-background-primary, #ffffff);
    color: var(--color-text-primary, #1f1f1f);
    font: inherit;
  }
  .btn {
    padding: 6px 12px;
    border-radius: 6px;
    border: 1px solid var(--color-border-primary, #d5d8de);
    background: var(--color-background-tertiary, #e5e7eb);
    color: var(--color-text-primary, #1f1f1f);
    cursor: pointer;
    font: inherit;
    font-weight: 600;
  }
  .hidden { display: none; }
</style>
</head>
<body>
<header>
  <h1>Roblox Optimum Inspector</h1>
  <span class="badge" id="version-badge">v${safeVersion}</span>
</header>
<div class="tabs" role="tablist">
  <button class="tab" role="tab" aria-selected="true" data-tab="standards">Standards Card</button>
  <button class="tab" role="tab" aria-selected="false" data-tab="packs">Packs &amp; Skills</button>
  <button class="tab" role="tab" aria-selected="false" data-tab="payload">Tool Result</button>
  <button class="tab hidden" role="tab" aria-selected="false" data-tab="check" id="tab-check">Quick Check</button>
</div>
<section class="panel active" id="panel-standards">
  <pre id="card-text">Waiting for tool result from host...</pre>
</section>
<section class="panel" id="panel-packs">
  <div id="packs-list" class="muted">No pack data received yet.</div>
</section>
<section class="panel" id="panel-payload">
  <pre id="raw-json">{}</pre>
</section>
<section class="panel" id="panel-check">
  <label for="check-kind" class="muted">Validator tool</label>
  <select id="check-kind">
    <option value="luau">check_luau (Luau source)</option>
    <option value="cloud">classify_open_cloud_call (METHOD /endpoint)</option>
  </select>
  <textarea id="check-input" rows="5" placeholder="Paste Luau code or 'POST /cloud/v2/universes/1/memory-store:flush'"></textarea>
  <button class="btn" type="button" id="run-check">Run Check</button>
  <pre id="check-output" style="margin-top:10px;">Ready.</pre>
</section>
<script>
(function () {
  var nextId = 1;
  var pendingCalls = {};
  var tabs = document.querySelectorAll('.tab');
  var panels = {
    standards: document.getElementById('panel-standards'),
    packs: document.getElementById('panel-packs'),
    payload: document.getElementById('panel-payload'),
    check: document.getElementById('panel-check')
  };

  function notifySize() {
    if (!window.parent || window.parent === window) return;
    window.parent.postMessage({
      jsonrpc: '2.0',
      method: 'ui/notifications/size-changed',
      params: { width: document.documentElement.scrollWidth, height: document.body.scrollHeight + 24 }
    }, '*');
  }

  for (var i = 0; i < tabs.length; i++) {
    tabs[i].addEventListener('click', function (ev) {
      var target = ev.currentTarget.getAttribute('data-tab');
      for (var j = 0; j < tabs.length; j++) {
        var active = tabs[j].getAttribute('data-tab') === target;
        tabs[j].setAttribute('aria-selected', active ? 'true' : 'false');
      }
      Object.keys(panels).forEach(function (k) {
        panels[k].classList.toggle('active', k === target);
      });
      notifySize();
    });
  }

  function applyHostContext(ctx) {
    if (!ctx) return;
    if (ctx.theme === 'dark' || ctx.theme === 'light') {
      document.documentElement.style.colorScheme = ctx.theme;
    }
    var vars = ctx.styles && ctx.styles.variables;
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        document.documentElement.style.setProperty(k, String(vars[k]));
      });
    }
  }

  function renderStructured(data) {
    if (!data || typeof data !== 'object') return;
    if (typeof data.version === 'string') {
      document.getElementById('version-badge').textContent = 'v' + data.version;
    }
    if (typeof data.card === 'string') {
      document.getElementById('card-text').textContent = data.card;
    }
    if (Array.isArray(data.packs)) {
      var host = document.getElementById('packs-list');
      host.textContent = '';
      host.className = '';
      data.packs.forEach(function (p) {
        var row = document.createElement('div');
        row.className = 'row';
        var left = document.createElement('strong');
        left.textContent = p.name;
        var right = document.createElement('span');
        right.className = 'muted';
        right.textContent = (p.skills || []).join(', ');
        row.appendChild(left);
        row.appendChild(right);
        host.appendChild(row);
      });
    }
    document.getElementById('raw-json').textContent = JSON.stringify(data, null, 2);
    notifySize();
  }

  document.getElementById('run-check').addEventListener('click', function () {
    var kind = document.getElementById('check-kind').value;
    var text = document.getElementById('check-input').value;
    var reqId = nextId++;
    var toolArgs = { name: 'check_luau', arguments: { source: text, path: 'Inspector.luau' } };
    if (kind === 'cloud') {
      var parts = text.trim().split(/\s+/);
      toolArgs = {
        name: 'classify_open_cloud_call',
        arguments: { method: parts[0] || 'GET', endpoint: parts[1] || '/' }
      };
    }
    pendingCalls[reqId] = true;
    document.getElementById('check-output').textContent = 'Running...';
    window.parent.postMessage({ jsonrpc: '2.0', id: reqId, method: 'tools/call', params: toolArgs }, '*');
  });

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return;
    var msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.method === 'ping' && msg.id !== undefined) {
      window.parent.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*');
      return;
    }
    if (msg.id === 1 && msg.result) {
      if (msg.result.hostContext) applyHostContext(msg.result.hostContext);
      if (msg.result.hostCapabilities && msg.result.hostCapabilities.serverTools) {
        document.getElementById('tab-check').classList.remove('hidden');
      }
      window.parent.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} }, '*');
      notifySize();
      return;
    }
    if (msg.id && pendingCalls[msg.id]) {
      delete pendingCalls[msg.id];
      var out = msg.error ? ('Error: ' + msg.error.message) : ((msg.result && msg.result.content && msg.result.content[0] && msg.result.content[0].text) || JSON.stringify(msg.result || {}, null, 2));
      document.getElementById('check-output').textContent = out;
      notifySize();
      return;
    }
    if (msg.method === 'ui/notifications/host-context-changed') {
      applyHostContext(msg.params);
      return;
    }
    if (msg.method === 'ui/notifications/tool-input' && msg.params) {
      document.getElementById('raw-json').textContent = JSON.stringify(msg.params.arguments || msg.params, null, 2);
      notifySize();
      return;
    }
    if (msg.method === 'ui/notifications/tool-cancelled') {
      document.getElementById('card-text').textContent = 'Tool call cancelled.';
      notifySize();
      return;
    }
    if (msg.method === 'ui/notifications/tool-result' && msg.params) {
      renderStructured(msg.params.structuredContent || msg.params);
    }
  });

  if (window.parent && window.parent !== window) {
    window.parent.postMessage({
      jsonrpc: '2.0',
      id: nextId++,
      method: 'ui/initialize',
      params: {
        protocolVersion: '2026-01-26',
        appInfo: { name: 'Roblox Optimum Inspector', version: '${safeVersion}' },
        appCapabilities: {}
      }
    }, '*');
  }
})();
</script>
</body>
</html>
`;
}
