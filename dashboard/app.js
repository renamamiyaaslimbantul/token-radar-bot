(() => {
  const data = window.RADAR_DATA;
  if (!data) return;

  const fmtUsd = (n) => {
    if (n == null) return 'N/A';
    if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
    if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
    return `$${n}`;
  };
  const fmtPct = (v) => {
    if (v == null) return '<span class="muted">-</span>';
    const cls = v >= 0 ? 'pos' : 'neg';
    return `<span class="${cls}">${v >= 0 ? '+' : ''}${v.toFixed(1)}%</span>`;
  };

  let scope = 'all';
  let sortKey = 'rank';
  let sortAsc = true;
  let selectedSlug = data.board[0]?.slug ?? null;

  const totalImplied = data.board.reduce((s, r) => s + r.implied_value_usd, 0);
  document.getElementById('meta-line').textContent =
    `Snapshot ${data.as_of} · ${data.early_size} pre-token · ${data.live_size} live-token peers`;
  document.getElementById('kpis').innerHTML = [
    ['Pre-Token Radar', data.early_size],
    ['Watchlist ($50M+)', data.watchlist_count],
    ['Live Peers', data.live_size],
    ['Total Implied FDV', fmtUsd(totalImplied)],
  ].map(([l, v]) => `<div class="kpi"><div class="label">${l}</div><div class="val">${v}</div></div>`).join('');

  const cats = [...new Set(data.board.map((r) => r.category))].sort();
  const catSel = document.getElementById('cat-filter');
  cats.forEach((c) => {
    const o = document.createElement('option');
    o.value = c;
    o.textContent = c;
    catSel.appendChild(o);
  });

  const chains = [...new Set(data.board.flatMap((r) => r.chains))].sort();
  const chSel = document.getElementById('chain-filter');
  chains.forEach((c) => {
    const o = document.createElement('option');
    o.value = c;
    o.textContent = c;
    chSel.appendChild(o);
  });

  function currentRows() {
    const q = document.getElementById('search').value.trim().toLowerCase();
    const cat = catSel.value;
    const ch = chSel.value;
    const src = scope === 'live' ? data.live : data.board;
    const filtered = src.filter((r) => {
      if (scope === 'watchlist' && !r.on_watchlist) return false;
      if (scope === 'early' && r.on_watchlist) return false;
      if (cat && r.category !== cat) return false;
      if (ch && !r.chains.includes(ch)) return false;
      if (q) {
        const hay = `${r.name} ${r.slug} ${r.category} ${r.chains.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    filtered.sort((a, b) => {
      const va = a[sortKey] ?? (scope === 'live' ? a.mcap_usd ?? 0 : 0);
      const vb = b[sortKey] ?? (scope === 'live' ? b.mcap_usd ?? 0 : 0);
      if (typeof va === 'string') return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortAsc ? va - vb : vb - va;
    });
    return filtered;
  }

  function renderDetail(row) {
    const el = document.getElementById('detail-panel');
    if (!row) {
      el.innerHTML = '<p class="muted">Select a protocol to inspect valuation and farm steps.</p>';
      return;
    }
    if (scope === 'live') {
      el.innerHTML = `
        <h2>${row.name} <span class="badge early">${row.symbol ?? 'LIVE'}</span></h2>
        <p class="muted">${row.category} · ${row.slug}</p>
        <div class="formula-grid">
          <div class="fbox"><div class="k">Market Cap</div><div class="v">${fmtUsd(row.mcap_usd)}</div></div>
          <div class="fbox"><div class="k">TVL</div><div class="v">${fmtUsd(row.tvl_usd)}</div></div>
          <div class="fbox"><div class="k">FDV / TVL</div><div class="v">${row.fdv_tvl ? row.fdv_tvl.toFixed(2) + 'x' : 'N/A'}</div></div>
          <div class="fbox"><div class="k">7d Change</div><div class="v">${fmtPct(row.change_7d)}</div></div>
        </div>
        <div>${row.chains.map((c) => `<span class="chain-pill">${c}</span>`).join('')}</div>
      `;
      return;
    }
    el.innerHTML = `
      <h2>#${row.rank} ${row.name}</h2>
      <p class="muted">${row.category} · ${row.slug} ${row.on_watchlist ? '<span class="badge watch">WATCHLIST</span>' : '<span class="badge early">EARLY RADAR</span>'}</p>
      <div class="formula-grid">
        <div class="fbox"><div class="k">Implied FDV</div><div class="v">${fmtUsd(row.implied_value_usd)}</div></div>
        <div class="fbox"><div class="k">TVL</div><div class="v">${fmtUsd(row.tvl_usd)}</div></div>
        <div class="fbox"><div class="k">Peer Multiple</div><div class="v">${row.peer_multiple}x</div></div>
        <div class="fbox"><div class="k">Growth × Maturity × Chain</div><div class="v">${row.growth_mult}× · ${row.maturity_mult}× · ${row.chain_mult}×</div></div>
      </div>
      <div>${row.chains.map((c) => `<span class="chain-pill">${c}</span>`).join('')}</div>
      <h3 style="margin:14px 0 6px;font-size:14px;">Concrete Farm Plan</h3>
      <ol class="steps">${row.farm_steps.map((s) => `<li>${s}</li>`).join('')}</ol>
    `;
  }

  function render() {
    const rows = currentRows();
    const tbody = document.getElementById('board-body');
    const shown = rows.slice(0, 120);
    if (!shown.some((r) => r.slug === selectedSlug)) {
      selectedSlug = shown[0]?.slug ?? null;
    }
    tbody.innerHTML = shown.map((r, idx) => {
      const sel = r.slug === selectedSlug ? 'selected' : '';
      const badge = scope === 'live'
        ? `<span class="badge early">${r.symbol ?? 'LIVE'}</span>`
        : r.on_watchlist
          ? '<span class="badge watch">WATCH</span>'
          : '<span class="badge early">EARLY</span>';
      const val = scope === 'live' ? fmtUsd(r.mcap_usd) : fmtUsd(r.implied_value_usd);
      const rank = scope === 'live' ? idx + 1 : r.rank;
      const age = scope === 'live' ? '-' : `${r.age_days}d`;
      return `<tr data-slug="${r.slug}" class="${sel}">
        <td>${rank}</td>
        <td><strong>${r.name}</strong>${badge}<div class="muted">${r.category}</div></td>
        <td>${fmtUsd(r.tvl_usd)}</td>
        <td>${fmtPct(r.change_7d)}</td>
        <td><strong>${val}</strong></td>
        <td>${age}</td>
        <td>${r.chains.slice(0, 2).join(', ')}${r.chains.length > 2 ? ` +${r.chains.length - 2}` : ''}</td>
      </tr>`;
    }).join('');
    renderDetail(shown.find((r) => r.slug === selectedSlug) ?? shown[0]);
  }

  document.getElementById('board-body').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-slug]');
    if (!tr) return;
    selectedSlug = tr.dataset.slug;
    render();
  });

  document.getElementById('scope-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-scope]');
    if (!btn) return;
    scope = btn.dataset.scope;
    document.querySelectorAll('#scope-tabs button').forEach((b) => b.classList.toggle('active', b === btn));
    render();
  });

  document.querySelectorAll('th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const k = th.dataset.sort;
      if (sortKey === k) sortAsc = !sortAsc;
      else { sortKey = k; sortAsc = k === 'rank' || k === 'name'; }
      render();
    });
  });

  ['search', 'cat-filter', 'chain-filter'].forEach((id) => {
    document.getElementById(id).addEventListener('input', render);
    document.getElementById(id).addEventListener('change', render);
  });

  // Support URL hash presets for deterministic screenshot capture
  const h = location.hash.slice(1);
  if (h === 'watchlist') {
    scope = 'watchlist';
    document.querySelectorAll('#scope-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.scope === 'watchlist'));
  } else if (h.startsWith('detail=')) {
    selectedSlug = h.slice(7);
  }
  render();
})();
