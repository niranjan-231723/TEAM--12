from fastapi import FastAPI

app = FastAPI(title="Code Solution Selector API")


@app.get("/")
def home():
    return {"message": "Code Solution Selector API is running"}


@app.get("/health")
def health():
    return {"status": "healthy"}