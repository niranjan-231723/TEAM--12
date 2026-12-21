from fastapi import FastAPI
from github_service import get_pull_requests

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