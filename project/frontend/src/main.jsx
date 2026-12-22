import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import './style.css';

const paths = {
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  repo:'M4 5h14a2 2 0 0 1 2 2v13H6a2 2 0 0 1-2-2z M4 17h16 M8 5v9',
  issue:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 8v5 M12 16h.01',
  pr:'M6 3v12 M18 9v6 M6 7h7a5 5 0 0 1 5 5 M3 18a3 3 0 1 0 6 0 3 3 0 0 0-6 0 M15 18a3 3 0 1 0 6 0 3 3 0 0 0-6 0 M3 4a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  chart:'M3 20h18 M6 16v-5 M12 16V5 M18 16V9',
  history:'M3 12a9 9 0 1 0 3-7 M3 3v6h6 M12 7v5l4 2',
  link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  arrow:'M5 12h14 M14 7l5 5-5 5',
  check:'M5 12l4 4L19 6',
  code:'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18',
  refresh:'M20 7v5h-5 M4 17v-5h5 M5 8a8 8 0 0 1 14-2l1 6 M4 12l1 6',
  external:'M13 4h7v7 M20 4L9 15 M10 4H4v16h16v-6',
  shield:'M12 2l9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6z M8 12l3 3 5-6',
  close:'M6 6l12 12 M18 6L6 18',
  clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2'
};

function Icon({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] || paths.code}/>
    </svg>
  );
}

const nav = [
  ['Overview', 'grid'],
  ['Issues', 'issue'],
  ['Pull requests', 'pr'],
  ['Compare', 'chart'],
  ['History', 'history']
];

const date = v => v ? new Date(v).toLocaleString() : '—';

function Badge({ children, tone = '' }) {
  return <span className={'badge ' + tone}>{children}</span>;
}

function Empty({ title, children }) {
  return (
    <div className="empty">
      <Icon name="code" size={30}/>
      <h3>{title}</h3>
      <p>{children}</p>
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

  useEffect(() => {
    api.health()
      .then(() => setOnline(true))
      .catch(() => setOnline(false));
  }, []);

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
  }

  const selected = issues.find(
    i => String(i.number) === issue
  );

  // Only the recommended PR is considered selected.
  function isWinner(pr) {
    return (
      result?.recommended != null &&
      String(pr.number) === String(result.recommended)
    );
  }

  return (
    <div className="shell">

      <aside>
        <div className="brand">
          <div className="brandmark">
            <Icon name="code" size={23}/>
          </div>

          <div>
            <strong>Impact</strong>
            <small>Code solution selector</small>
          </div>
        </div>

        <div className="side-label">WORKSPACE</div>

        <nav>
          {nav.map(([p, i]) => (
            <button
              key={p}
              className={page === p ? 'active' : ''}
              onClick={() => navTo(p)}
            >
              <Icon name={i}/>
              {p}
            </button>
          ))}
        </nav>

        <div className="side-bottom">
          <div className="side-label">REPOSITORY</div>

          <div className="side-repo">
            <Icon name="repo"/>
            <span>{repo?.fullName || 'Not connected'}</span>
          </div>
        </div>
      </aside>

      <main>
        <header>
          <div className="crumb">
            Workspace <span>/</span> <b>{page}</b>
          </div>

          <div className="status">
            <i className={online ? 'on' : ''}/>
            {online
              ? 'API connected'
              : online === null
                ? 'Checking API'
                : 'API offline'}
          </div>
        </header>

        <div className="content">

          <div className="heading">
            <div>
              <div className="eyebrow">
                CODE IMPACT ANALYSIS
              </div>

              <h1>{page}</h1>

              <p>
                {{
                  Overview: 'Inspect repository activity and evaluate competing solutions.',
                  Issues: 'Open issues available for solution comparison.',
                  'Pull requests': 'Review open pull requests in the repository.',
                  Compare: 'Compare linked solutions and select the best solution.',
                  History: 'Previous comparison results saved in MongoDB.'
                }[page]}
              </p>
            </div>

            {repo && (
              <button
                disabled={busy}
                onClick={() => run(() => load(repo))}
              >
                <Icon name="refresh"/> Refresh
              </button>
            )}
          </div>

          <form className="panel connect" onSubmit={connect}>
            <div className="panel-title">
              <Icon name="repo"/> Repository
            </div>

            <div className="input-row">
              <input
                type="url"
                required
                placeholder="https://github.com/owner/repository"
                value={url}
                onChange={e => setUrl(e.target.value)}
              />

              <button className="primary" disabled={busy}>
                {busy ? 'Working…' : 'Connect repository'}
                <Icon name="arrow"/>
              </button>
            </div>

            {repo && (
              <div className="connected">
                <Badge tone="green">Connected</Badge>

                {' '}

                <a
                  href={repo.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {repo.fullName} <Icon name="external" size={13}/>
                </a>

                <span> · {repo.defaultBranch}</span>
              </div>
            )}
          </form>

          {error && (
            <div className="error" role="alert">
              {error}

              <button
                onClick={() => setError('')}
                aria-label="Dismiss error"
              >
                <Icon name="close"/>
              </button>
            </div>
          )}

          {!repo ? (
            <Empty title="Connect a repository">
              Enter a GitHub repository URL to load issues and pull requests.
            </Empty>
          ) : (
            <>

              {page === 'Overview' && (
                <>
                  <div className="stats">
                    {[
                      ['Open issues', issues.length, 'issue'],
                      ['Open pull requests', prs.length, 'pr'],
                      ['Comparisons', history.length, 'chart']
                    ].map(([label, val, icon]) => (
                      <div className="panel stat" key={label}>
                        <div>
                          <span>{label}</span>
                          <Icon name={icon}/>
                        </div>

                        <strong>{val}</strong>
                      </div>
                    ))}
                  </div>

                  <section className="panel">
                    <div className="section-head">
                      <h2>Open issues</h2>

                      <button onClick={() => navTo('Issues')}>
                        View all <Icon name="arrow"/>
                      </button>
                    </div>

                    {issueList(issues.slice(0, 5), compare)}
                  </section>
                </>
              )}

              {page === 'Issues' && (
                <section className="panel">
                  <div className="section-head">
                    <h2>Issues</h2>
                    <Badge>{issues.length} open</Badge>
                  </div>

                  {issueList(issues, compare)}
                </section>
              )}

              {page === 'Pull requests' && (
                <section className="panel">
                  <div className="section-head">
                    <h2>Open pull requests</h2>
                    <Badge>{prs.length} open</Badge>
                  </div>

                  {prs.length ? prs.map(p => (
                    <div className="item" key={p.number}>
                      <div className="item-icon">
                        <Icon name="pr"/>
                      </div>

                      <div className="grow">
                        <a
                          href={p.html_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {p.title}
                        </a>

                        <small>
                          #{p.number} · {p.user?.login} · {date(p.created_at)}
                        </small>
                      </div>

                      <Badge tone="green">Open</Badge>
                    </div>
                  )) : (
                    <Empty title="No open pull requests"/>
                  )}
                </section>
              )}

              {page === 'Compare' && (
                <>
                  <section className="panel">
                    <h2>Select an issue</h2>

                    <form
                      className="input-row"
                      onSubmit={e => {
                        e.preventDefault();
                        compare(issue);
                      }}
                    >
                      <select
                        required
                        value={issue}
                        onChange={e => {
                          setIssue(e.target.value);
                          setResult(null);
                        }}
                      >
                        <option value="">
                          Choose an open issue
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

                    {selected && (
                      <p className="muted">{selected.title}</p>
                    )}
                  </section>

                  {result && (
                    <section className="panel">

                      <div className="section-head">
                        <h2>Comparison results</h2>

                        <Badge>
                          {result.results.length} solutions
                        </Badge>
                      </div>

                      {/* Display exactly one recommended solution */}

                      {result.recommended != null ? (
                        <div className="solution">
                          <div className="section-head">
                            <h3>Best solution</h3>
                            <Badge tone="green">Selected</Badge>
                          </div>

                          <p>
                            <strong>
                              PR #{result.recommended}
                            </strong>
                          </p>

                          <p>
                            <strong>Recommendation reason:</strong>{' '}
                            {result.recommendationReason ||
                              'Highest-ranked eligible solution.'}
                          </p>
                        </div>
                      ) : (
                        <div className="solution">
                          <Badge tone="amber">
                            No solution selected
                          </Badge>

                          <p>
                            No recommended solution is available
                            for this comparison.
                          </p>
                        </div>
                      )}

                      {/* Individual solution results */}

                      {result.results.length ? (
                        result.results.map(r => (
                          <div
                            className="solution"
                            key={r.number}
                          >
                            <div className="section-head">
                              <div>
                                <a
                                  href={r.url}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  #{r.number} · {r.title}
                                </a>

                                <small>by {r.author}</small>
                              </div>

                              <Badge
                                tone={isWinner(r) ? 'green' : 'amber'}
                              >
                                {isWinner(r)
                                  ? 'Selected'
                                  : 'Not selected'}
                              </Badge>
                            </div>

                            <div className="score">
                              Score <b>{r.score}/100</b>
                            </div>

                            <div className="metrics">
                              <span>CI: {r.ci}</span>
                              <span>Files: {r.changedFiles}</span>
                              <span>Tests: {r.testFiles}</span>
                              <span>
                                +{r.additions} / −{r.deletions}
                              </span>
                            </div>

                            <details>
                              <summary>
                                Score breakdown and files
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
                        ))
                      ) : (
                        <Empty title="No linked solutions">
                          PR descriptions must reference the issue
                          using a closing keyword such as “Fixes #3”.
                        </Empty>
                      )}

                    </section>
                  )}
                </>
              )}

              {page === 'History' && (
                <section className="panel">
                  <div className="section-head">
                    <h2>Saved comparisons</h2>
                  </div>

                  {history.length ? history.map(h => (
                    <div className="item" key={h._id}>
                      <Icon name="history"/>

                      <div className="grow">
                        <b>Issue #{h.issueNumber}</b>

                        <small>
                          {date(h.createdAt)} · {h.results?.length || 0} solutions
                        </small>
                      </div>

                      <button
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
                    <Empty title="No comparisons yet"/>
                  )}
                </section>
              )}

            </>
          )}
        </div>
      </main>

      {modal && (
        <div className="overlay">
          <form
            className="panel dialog"
            onSubmit={act}
            role="dialog"
            aria-modal="true"
          >
            <h2>Confirm {modal.action}</h2>

            <p>
              This will {modal.action} pull request
              {' '}#{modal.pr.number} on GitHub.
              This action changes the repository.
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

            {error && <p className="error">{error}</p>}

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
                Confirm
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
      <div className="item-icon">
        <Icon name="issue"/>
      </div>

      <div className="grow">
        <a
          href={i.html_url}
          target="_blank"
          rel="noreferrer"
        >
          {i.title}
        </a>

        <small>
          #{i.number} · {i.user?.login} · {date(i.created_at)}
        </small>
      </div>

      <button onClick={() => compare(i.number)}>
        Compare <Icon name="arrow"/>
      </button>
    </div>
  )) : (
    <Empty title="No open issues"/>
  );
}

createRoot(document.getElementById('root')).render(<App/>);