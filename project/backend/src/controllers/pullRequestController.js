import { timingSafeEqual } from 'node:crypto';
import {
  getPRs,
  getPR,
  getPRReady,
  closePR,
  mergePR,
  invalidateRepoCache
} from '../services/githubService.js';

function authorize(req) {
  const expected = process.env.ACTION_KEY || '';
  const actual = req.get('X-Action-Key') || '';
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) {
    throw Object.assign(new Error('Action not authorized'), { status: 403 });
  }
}

export async function pullRequests(req, res) {
  res.json(await getPRs(req.params.owner, req.params.repo));
}

export async function close(req, res) {
  authorize(req);
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { owner, repo, prNumber } = req.params;

  if (body.confirm !== true) {
    throw Object.assign(new Error('Explicit confirmation required'), { status: 400 });
  }

  const pr = await getPR(owner, repo, prNumber);
  if (pr.state !== 'open') {
    throw Object.assign(new Error('PR is not open'), { status: 409 });
  }
  if (body.sha && pr.head?.sha && body.sha !== pr.head.sha) {
    throw Object.assign(new Error('PR changed; review before closing'), { status: 409 });
  }

  const result = await closePR(owner, repo, prNumber);
  invalidateRepoCache(owner, repo);
  res.json(result);
}

export async function merge(req, res) {
  authorize(req);
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const { owner, repo, prNumber } = req.params;

  if (body.confirm !== true || !body.sha) {
    throw Object.assign(new Error('Confirmation and head SHA required'), { status: 400 });
  }

  const pr = await getPRReady(owner, repo, prNumber);
  if (
    pr.state !== 'open' ||
    pr.draft ||
    pr.mergeable !== true ||
    pr.head?.sha !== body.sha
  ) {
    throw Object.assign(new Error('PR changed or cannot be merged'), { status: 409 });
  }

  const result = await mergePR(owner, repo, prNumber, body.sha);
  invalidateRepoCache(owner, repo);
  res.json(result);
}
