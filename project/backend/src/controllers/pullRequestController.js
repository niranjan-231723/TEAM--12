import { timingSafeEqual } from 'node:crypto';
import { getPRs,getPR,closePR,mergePR } from '../services/githubService.js';
function authorize(req) {
  const expected=process.env.ACTION_KEY || ''; const actual=req.get('X-Action-Key') || '';
  const a=Buffer.from(actual), b=Buffer.from(expected);
  if (!expected || a.length !== b.length || !timingSafeEqual(a,b)) throw Object.assign(new Error('Action not authorized'),{status:403});
}
export async function pullRequests(req,res) { res.json(await getPRs(req.params.owner,req.params.repo)); }
export async function close(req,res) {
  authorize(req); const {owner,repo,prNumber}=req.params;
  if (req.body.confirm !== true) throw Object.assign(new Error('Explicit confirmation required'),{status:400});
  const pr=await getPR(owner,repo,prNumber);
  if (pr.state !== 'open') throw Object.assign(new Error('PR is not open'),{status:409});
  res.json(await closePR(owner,repo,prNumber));
}
export async function merge(req,res) {
  authorize(req); const {owner,repo,prNumber}=req.params;
  if (req.body.confirm !== true || !req.body.sha) throw Object.assign(new Error('Confirmation and head SHA required'),{status:400});
  const pr=await getPR(owner,repo,prNumber);
  if (pr.state !== 'open' || pr.draft || pr.mergeable !== true || pr.head.sha !== req.body.sha) throw Object.assign(new Error('PR changed or cannot be merged'),{status:409});
  res.json(await mergePR(owner,repo,prNumber,req.body.sha));
}
