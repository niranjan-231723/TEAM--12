import json
from urllib.request import Request, urlopen


def get_pull_requests(owner, repo):
    url = f"https://api.github.com/repos/{owner}/{repo}/pulls"

    request = Request(
        url,
        headers={"Accept": "application/vnd.github+json"}
    )

    with urlopen(request, timeout=15) as response:
        return json.loads(response.read().decode("utf-8"))

def get_changed_files(owner, repo, pr_number):
    url = f"https://api.github.com/repos/{owner}/{repo}/pulls/{pr_number}/files"

    request = Request(
        url,
        headers={"Accept": "application/vnd.github+json"}
    )

    with urlopen(request, timeout=15) as response:
        return json.loads(response.read().decode("utf-8"))