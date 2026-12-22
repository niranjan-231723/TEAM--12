import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import './style.css';

const nav = [
  'Overview',
  'Issues',
  'Pull requests',
  'Compare',
  'History'
];

const date = v => v ? new Date(v).toLocaleString() : '—';
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ciLabel = { passed: 'passed', failed: 'failed', pending: 'pending', unknown: 'not run' };
const pageCopy = {
  Overview: 'Compare open pull requests and pick the strongest fix for an issue.',
  Issues: 'Open issues in this repository. Start a comparison from any issue.',
  'Pull requests': 'Open pull requests waiting for review.',
  Compare: 'Choose an issue to rank the pull requests linked to it.',
  History: 'Saved comparison results for this repository.'
};

function Empty({ title, children }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

function HeroScene() {
  const ref = useRef(null);

  function enabled() {
    return (
      window.matchMedia('(pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function move(e) {
    if (!ref.current || !enabled()) return;
    const r = ref.current.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) - 0.5;
    const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) - 0.5;
    ref.current.style.setProperty('--sx', `${px * 14}deg`);
    ref.current.style.setProperty('--sy', `${-py * 10}deg`);
    ref.current.style.setProperty('--px', `${px * 16}px`);
    ref.current.style.setProperty('--py', `${py * 10}px`);
  }

  function leave() {
    if (!ref.current) return;
    ref.current.style.setProperty('--sx', '0deg');
    ref.current.style.setProperty('--sy', '0deg');
    ref.current.style.setProperty('--px', '0px');
    ref.current.style.setProperty('--py', '0px');
  }

  return (
    <div
      className="hero-visual"
      ref={ref}
      onPointerMove={move}
      onPointerLeave={leave}
      aria-hidden="true"
    >
      <div className="scene-aura"/>
      <div className="scene">
        <div className="scene-float">
          <div className="scene-orbit"/>
          <div className="scene-floor"/>

          <div className="scene-card card-back">
            <div className="scene-card-head">
              <span className="scene-pr">PR #482</span>
              <span className="scene-state">Candidate</span>
            </div>
            <div className="scene-title">Refactor retry backoff</div>
            <div className="scene-score"><strong>74</strong><span>/100</span></div>
            <div className="scene-bar"><i style={{ width: '74%' }}/></div>
          </div>

          <div className="scene-card card-mid">
            <div className="scene-card-head">
              <span className="scene-pr">PR #517</span>
              <span className="scene-state">Candidate</span>
            </div>
            <div className="scene-title">Guard queue on reconnect</div>
            <div className="scene-score"><strong>81</strong><span>/100</span></div>
            <div className="scene-bar"><i style={{ width: '81%' }}/></div>
          </div>

          <div className="scene-card card-front">
            <div className="scene-card-head">
              <span className="scene-pr">PR #503</span>
              <span className="scene-selected">Selected</span>
            </div>
            <div className="scene-title">Fix race condition in sync engine</div>
            <div className="scene-score"><strong>94</strong><span>/100</span></div>
            <div className="scene-bar"><i style={{ width: '94%' }}/></div>
            <div className="scene-meta">
              <span>CI passing</span>
              <span>12 files</span>
              <span>+184 −52</span>
            </div>
          </div>

          <div className="scene-chip chip-one"><i/>CI passing</div>
          <div className="scene-chip chip-two">18 tests</div>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [url, setUrl] = useState('');
  const [repo, setRepo] = useState(null);
  const [page, setPage] = useState('Overview');

  const [issues, setIssues] = useState([]);
  const [prs, setPrs] = useState([]);
  const [history, setHistory] = useState([]);

  const [issue, setIssue] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(null);

  const [modal, setModal] = useState(null);
  const [key, setKey] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    api.health()
      .then(() => setOnline(true))
      .catch(() => setOnline(false));
  }, []);

  useEffect(() => {
    const items = document.querySelectorAll('[data-reveal]:not(.in)');
    if (!items.length) return;

    if (
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      items.forEach(el => el.classList.add('in'));
      return;
    }

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });

    items.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [page, repo, result, issues, prs, history]);

  async function run(fn) {
    setBusy(true);
    setError('');

    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function load(r) {
    const [i, p, h] = await Promise.all([
      api.issues(r),
      api.prs(r),
      api.history(r)
    ]);

    setIssues(i);
    setPrs(p);
    setHistory(h);
  }

  async function connect(e) {
    e.preventDefault();

    await run(async () => {
      const r = await api.register(url.trim());

      await load(r);

      setRepo(r);
      setResult(null);
      setIssue('');
      setPage('Overview');
      setOnline(true);
    });
  }

  async function compare(n) {
    if (!repo || !/^([1-9]\d*)$/.test(String(n))) return;

    setPage('Compare');
    setIssue(String(n));
    setResult(null);

    await run(async () => {
      const v = await api.compare(repo, n);

      setResult(v);
      setHistory(await api.history(repo));
    });
  }

  function openAction(pr, action) {
    setModal({ pr, action });
    setKey('');
    setConfirm(false);
  }

  async function act(e) {
    e.preventDefault();

    if (!modal || !confirm || !key) return;

    await run(async () => {
      await api.action(
        repo,
        modal.pr.number,
        modal.action,
        key,
        modal.pr.sha
      );

      setModal(null);
      setKey('');
      setConfirm(false);
      setResult(null);

      await load(repo);
      setPage('Pull requests');
    });
  }

  function navTo(p) {
    setPage(p);
    setError('');
    setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return;

    const onKey = e => {
      if (e.key === 'Escape') setMenuOpen(false);
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    setMenuOpen(false);
  }, [page]);

  const apiLabel = online
    ? 'API connected'
    : online === null
      ? 'Checking API'
      : 'API offline';

  // Only the recommended PR is considered selected.
  function isWinner(pr) {
    return (
      result?.recommended != null &&
      String(pr.number) === String(result.recommended)
    );
  }

  return (
    <div className="shell">

      <main>
        <div className={'progress' + (busy ? ' on' : '')} aria-hidden="true"/>

        <header className="topbar">
          <div className="topbar-row">
            <div className="brand">
              <strong>Impact<span>.</span></strong>
            </div>

            <nav
              id="primary-nav"
              className={'top-nav' + (menuOpen ? ' open' : '')}
              aria-label="Workspace"
            >
              {nav.map(p => (
                <button
                  key={p}
                  className={page === p ? 'active' : ''}
                  aria-current={page === p ? 'page' : undefined}
                  onClick={() => navTo(p)}
                >
                  {p}
                </button>
              ))}
            </nav>

            <div className="top-actions">
              <div className="status" role="status" aria-label={apiLabel}>
                <i className={online ? 'on' : ''}/>
                <span className="status-text">{apiLabel}</span>
              </div>

              <div
                className={'top-repo' + (repo ? ' on' : '')}
                title={repo?.fullName || 'Not connected'}
              >
                <span>{repo?.fullName || 'Not connected'}</span>
              </div>

              <button
                type="button"
                className="menu-toggle"
                aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={menuOpen}
                aria-controls="primary-nav"
                onClick={() => setMenuOpen(v => !v)}
              >
                {menuOpen ? 'Close' : 'Menu'}
              </button>
            </div>
          </div>
        </header>

        <div className="content">

          <div className={'hero-grid' + (repo ? ' single' : '')}>
            <div className="hero-main">
              <div className="heading">
                <div>
                  <h1>{page}</h1>

                  <p>{pageCopy[page]}</p>
                </div>

                {repo && (
                  <button
                    className="ghost"
                    disabled={busy}
                    onClick={() => run(() => load(repo))}
                  >
                    Refresh
                  </button>
                )}
              </div>

              <div className="hero-side">
                <form className="panel connect" onSubmit={connect}>
                  <label className="panel-title" htmlFor="repo-url">
                    Repository
                  </label>

                  <div className="input-row">
                    <input
                      id="repo-url"
                      type="url"
                      required
                      placeholder="https://github.com/owner/repository"
                      value={url}
                      onChange={e => setUrl(e.target.value)}
                    />

                    <button className="primary" disabled={busy}>
                      {busy ? 'Working…' : 'Connect repository'}
                    </button>
                  </div>

                  {repo && (
                    <div className="connected">
                      <span className="state on"><i/>Connected</span>

                      <a
                        href={repo.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {repo.fullName}
                      </a>

                      <span className="mono">{repo.defaultBranch}</span>
                    </div>
                  )}
                </form>

                {error && (
                  <div className="error" role="alert">
                    {error}

                    <button
                      className="error-close"
                      onClick={() => setError('')}
                      aria-label="Dismiss error"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {!repo && <HeroScene/>}
          </div>

          {repo && (
            <div className="page-body" key={page}>

              {page === 'Overview' && (
                <>
                  <div className="stats reveal" data-reveal>
                    {[
                      ['Open issues', issues.length],
                      ['Open pull requests', prs.length],
                      ['Comparisons', history.length]
                    ].map(([label, val]) => (
                      <div className="stat" key={label}>
                        <span className="stat-label">{label}</span>
                        <strong>{val}</strong>
                      </div>
                    ))}
                  </div>

                  <section className="panel reveal" data-reveal style={{ '--reveal-delay': '80ms' }}>
                    <div className="section-head">
                      <h2>Open issues</h2>

                      <button className="ghost" onClick={() => navTo('Issues')}>
                        View all
                      </button>
                    </div>

                    {issueList(issues.slice(0, 5), compare)}
                  </section>
                </>
              )}

              {page === 'Issues' && (
                <section className="panel reveal" data-reveal>
                  <div className="section-head">
                    <h2>All open issues</h2>
                    <span className="meta-count">{issues.length} open</span>
                  </div>

                  {issueList(issues, compare)}
                </section>
              )}

              {page === 'Pull requests' && (
                <section className="panel reveal" data-reveal>
                  <div className="section-head">
                    <h2>All open pull requests</h2>
                    <span className="meta-count">{prs.length} open</span>
                  </div>

                  {prs.length ? prs.map(p => (
                    <div className="item" key={p.number}>
                      <span className="row-num mono">#{p.number}</span>

                      <div className="grow">
                        <a
                          href={p.html_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {p.title}
                        </a>

                        <small>
                          {p.user?.login} · {date(p.created_at)}
                        </small>
                      </div>
                    </div>
                  )) : (
                    <Empty title="No open pull requests">
                      Nothing is waiting for review in this repository.
                    </Empty>
                  )}
                </section>
              )}

              {page === 'Compare' && (
                <>
                  <section className="panel reveal" data-reveal>
                    <div className="panel-title">New comparison</div>
                    <h2>Select an issue</h2>

                    <form
                      className="input-row"
                      onSubmit={e => {
                        e.preventDefault();
                        compare(issue);
                      }}
                    >
                      <select
                        aria-label="Select an open issue"
                        required
                        value={issue}
                        onChange={e => {
                          setIssue(e.target.value);
                          setResult(null);
                        }}
                      >
                        <option value="" disabled>
                          Select an open issue
                        </option>

                        {issues.map(i => (
                          <option key={i.number} value={i.number}>
                            #{i.number} — {i.title}
                          </option>
                        ))}
                      </select>

                      <button
                        className="primary"
                        disabled={busy || !issue}
                      >
                        {busy ? 'Analyzing…' : 'Compare solutions'}
                      </button>
                    </form>

                  </section>

                  {result && (
                    <section className="results reveal" data-reveal>

                      <div className="section-head results-head">
                        <h2>Comparison results</h2>

                        <span className="meta-count">
                          {count(result.results.length, 'solution')}
                        </span>
                      </div>

                      {/* Display exactly one recommended solution */}

                      {result.recommended != null ? (
                        <div className="recommendation">
                          <div>
                            <div className="rec-label">Recommended solution</div>
                            <h3>PR #{result.recommended}</h3>
                          </div>

                          <p>
                            {result.recommendationReason ||
                              'Highest-ranked eligible solution.'}
                          </p>
                        </div>
                      ) : (
                        <div className="recommendation empty-recommendation">
                          <span className="rec-label">No eligible solution</span>

                          <p>
                            No linked pull request passed the eligibility checks.
                          </p>
                        </div>
                      )}

                      {/* Individual solution results */}

                      {result.results.length ? (
                        <div className="solution-list">
                          {result.results.map((r, index) => (
                            <div
                              className={
                                'solution reveal' +
                                (isWinner(r) ? ' winner' : '')
                              }
                              data-reveal
                              style={{ '--reveal-delay': `${80 + index * 70}ms` }}
                              key={r.number}
                            >
                              <div className="section-head">
                                <div className="solution-title">
                                  <a
                                    href={r.url}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    <span className="mono">#{r.number}</span> {r.title}
                                  </a>

                                  <small>by {r.author}</small>
                                </div>

                                <span className={'state' + (isWinner(r) ? ' on' : '')}>
                                  {isWinner(r) ? 'Selected' : r.eligible ? 'Eligible' : 'Ineligible'}
                                </span>
                              </div>

                              <div className="score-row">
                                <div className="score">
                                  <span>Score</span>
                                  <b>{r.score}<em>/100</em></b>
                                </div>

                                <div className="score-bar" aria-hidden="true">
                                  <i
                                    className={isWinner(r) ? 'on' : ''}
                                    style={{ width: `${Math.max(0, Math.min(100, Number(r.score) || 0))}%` }}
                                  />
                                </div>
                              </div>

                              <div className="metrics">
                                <span>CI {ciLabel[r.ci] || r.ci}</span>
                                <span>{count(r.changedFiles, 'file')}</span>
                                <span>{count(r.testFiles, 'test')}</span>
                                <span>
                                  +{r.additions} −{r.deletions}
                                </span>
                              </div>

                              <details>
                                <summary>
                                  Score details and changed files
                                </summary>

                                <p>
                                  {Object.entries(r.breakdown || {})
                                    .map(([k, v]) => `${k}: ${v}`)
                                    .join(' · ')}
                                </p>

                                {r.files?.map(f => (
                                  <div
                                    className="file"
                                    key={f.filename}
                                  >
                                    {f.filename}
                                    <span>
                                      +{f.additions} −{f.deletions}
                                    </span>
                                  </div>
                                ))}
                              </details>

                              {!result.historical && (
                                <div className="actions">

                                  <button
                                    className="ghost"
                                    disabled={busy}
                                    onClick={() => openAction(r, 'close')}
                                  >
                                    Close PR
                                  </button>

                                  <button
                                    className={isWinner(r) ? 'primary' : ''}
                                    disabled={
                                      busy ||
                                      !isWinner(r) ||
                                      !r.eligible
                                    }
                                    onClick={() => openAction(r, 'merge')}
                                  >
                                    {isWinner(r)
                                      ? 'Merge selected PR'
                                      : 'Merge PR'}
                                  </button>

                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <Empty title="No linked pull requests">
                          Add a closing keyword such as “Fixes #3” to a pull request description to link it to this issue.
                        </Empty>
                      )}

                    </section>
                  )}
                </>
              )}

              {page === 'History' && (
                <section className="panel reveal" data-reveal>
                  <div className="section-head">
                    <h2>Recent comparisons</h2>
                    <span className="meta-count">
                      {history.length === 1 ? '1 saved' : `${history.length} saved`}
                    </span>
                  </div>

                  {history.length ? history.map((h, index) => (
                    <div className="item" key={h._id}>
                      <span className="row-num mono">
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <div className="grow">
                        <b>Issue <span className="mono">#{h.issueNumber}</span></b>

                        <small>
                          {date(h.createdAt)} · {count(h.results?.length || 0, 'solution')}
                        </small>
                      </div>

                      <button
                        className="ghost"
                        onClick={() => {
                          setIssue(String(h.issueNumber));

                          setResult({
                            results: h.results || [],
                            recommended: h.recommended ?? null,
                            recommendationReason: h.recommendationReason,
                            historical: true
                          });

                          setPage('Compare');
                        }}
                      >
                        View
                      </button>
                    </div>
                  )) : (
                    <Empty title="No comparisons yet">
                      Run a comparison and the result will be saved here.
                    </Empty>
                  )}
                </section>
              )}

            </div>
          )}
        </div>
      </main>

      {modal && (
        <div className="overlay">
          <form
            className="dialog"
            onSubmit={act}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
          >
            <div className="dialog-head">
              <h2 id="dialog-title">Confirm {modal.action}</h2>

              <button
                type="button"
                className="icon-button"
                aria-label="Close dialog"
                onClick={() => {
                  setModal(null);
                  setError('');
                  setKey('');
                }}
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <p>
              {modal.action === 'merge'
                ? 'This will merge pull request '
                : 'This will close pull request '}
              <span className="mono">#{modal.pr.number}</span> on GitHub immediately.
            </p>

            <label>
              Action key

              <input
                type="password"
                autoComplete="off"
                required
                value={key}
                onChange={e => setKey(e.target.value)}
              />
            </label>

            <label className="check">
              <input
                type="checkbox"
                checked={confirm}
                onChange={e => setConfirm(e.target.checked)}
              />

              I confirm this action
            </label>

            {error && <p className="error" role="alert">{error}</p>}

            <div className="actions">
              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  setError('');
                  setKey('');
                }}
              >
                Cancel
              </button>

              <button
                className="primary"
                disabled={busy || !confirm || !key}
              >
                {busy
                  ? 'Working…'
                  : modal.action === 'merge'
                    ? 'Merge pull request'
                    : 'Close pull request'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}

function issueList(items, compare) {
  return items.length ? items.map(i => (
    <div className="item" key={i.number}>
      <span className="row-num mono">#{i.number}</span>

      <div className="grow">
        <a
          href={i.html_url}
          target="_blank"
          rel="noreferrer"
        >
          {i.title}
        </a>

        <small>
          {i.user?.login} · {date(i.created_at)}
        </small>
      </div>

      <button className="ghost" onClick={() => compare(i.number)}>
        Compare
      </button>
    </div>
  )) : (
    <Empty title="No open issues">
      Everything is closed in this repository.
    </Empty>
  );
}

createRoot(document.getElementById('root')).render(<App/>);