import { parseRepoUrl } from '../utils/parseRepoUrl.js';
import { getRepo } from '../services/githubService.js';
export async function repository(req,res) {
  const {owner,repo} = parseRepoUrl(req.body.url);
  const data = await getRepo(owner,repo);
  res.json({owner,repo,fullName:data.full_name,url:data.html_url,defaultBranch:data.default_branch});
}
