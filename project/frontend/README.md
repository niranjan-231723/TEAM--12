# Impact frontend
Requires Node.js 22+ and the existing backend running on port 5000.
From this frontend folder run:
    npm install
    npm run dev
Open http://localhost:5173. The backend CORS default allows this origin.
If needed, copy .env.example to .env and adjust VITE_API_URL.
Connect a GitHub repository URL. Compare an issue to see linked open PRs.
Merge/close actions require the backend ACTION_KEY and explicit confirmation.
Never put GitHub tokens, MongoDB credentials or ACTION_KEY in frontend environment files.
Historical results are read-only. Backend comparison uses heuristic metrics, not a semantic correctness proof.
