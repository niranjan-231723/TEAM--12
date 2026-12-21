from fastapi import FastAPI
from github_service import get_pull_requests, get_changed_files

app = FastAPI(title="Code Solution Selector API")


@app.get("/")
def home():
    return {"message": "Code Solution Selector API is running"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/pull-requests/{owner}/{repo}")
def fetch_pull_requests(owner: str, repo: str):
    return get_pull_requests(owner, repo)

@app.get("/pull-requests/{owner}/{repo}/{pr_number}/files")
def changed_files(owner: str, repo: str, pr_number: int):
    return get_changed_files(owner, repo, pr_number)