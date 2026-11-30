<div align="center">

<img src="docs/autopsy-banner.svg" alt="AUTOPSY â€” The anatomy of intelligence" width="100%" />

[![Typing SVG](https://readme-typing-svg.demolab.com?font=IBM+Plex+Mono&size=17&pause=1200&color=91B900&center=true&vCenter=true&width=560&lines=Every+failed+prompt+leaves+a+trace.;Dissect.+Experiment.+Evaluate.+Reconstruct.)](https://github.com/oishipaul45-engineer/AUTOPSY)

![React](https://img.shields.io/badge/React-10110E?style=for-the-badge&logo=react&logoColor=00FFCC)
![TypeScript](https://img.shields.io/badge/TypeScript-10110E?style=for-the-badge&logo=typescript&logoColor=3178C6)
![FastAPI](https://img.shields.io/badge/FastAPI-10110E?style=for-the-badge&logo=fastapi&logoColor=00FFCC)
![Gemini](https://img.shields.io/badge/Gemini-10110E?style=for-the-badge&logo=googlegemini&logoColor=BD9AFF)
![SQLite](https://img.shields.io/badge/SQLite-10110E?style=for-the-badge&logo=sqlite&logoColor=CCFF00)
![Status](https://img.shields.io/badge/STATUS-Experimental%20prototype-CCFF00?style=for-the-badge)

**A forensic laboratory for natural-language instructions.**

[The problem](#01--the-problem) Â· [Architecture](#03--architecture) Â· [Evidence](#04--a-real-investigation) Â· [Run locally](#06--run-locally)

</div>

---

## 01 / The problem

When an AI response disappoints, developers often rewrite the entire prompt without knowing which instruction actually mattered. AUTOPSY turns that guessing process into a structured experiment: isolate instructions, replay controlled variations, compare outputs against a common target, and retest a proposed reconstruction.

> Everyone is teaching AI how to answer. AUTOPSY investigates why it fails.

The goal is not to guarantee a better prompt, but to make proposed improvements inspectable and testable.

## 02 / Inside the laboratory

| Instrument | Purpose |
| --- | --- |
| ðŸ§¬ Prompt DNA | Inspect tested spans and their observed score differences. |
| ðŸ”¬ Semantic dissection | Propose exact-span removals or replacements with explicit hypotheses. |
| ðŸ§ª Controlled replay | Generate outputs for the original prompt and isolated variations. |
| âš–ï¸ Comparative evaluation | Score anonymized responses against a shared task and expected result. |
| ðŸ•¸ï¸ Experiment topology | Explore branching experiments and inspect individual specimens. |
| ðŸ©¹ Reconstruction | Propose exact-span edits, record rationales and independently replay the resulting prompt. |
| ðŸ—ƒï¸ Evidence archive | Store completed investigations locally in SQLite. |
| ðŸ“„ Evidence export | Preserve machine-readable case reports and inspect actual outputs. |

## 03 / Architecture

```mermaid
flowchart TD
    U[Original prompt + failed output + expected result] --> F[React / TypeScript laboratory]
    F --> A[FastAPI job endpoint]
    A --> M[Semantic mutation generator]
    M --> V[Exact-span validation]
    V --> R[Baseline and variation replays]
    R --> J[Anonymized preliminary evaluation]
    J --> C[Evidence-informed reconstruction]
    C --> T[Independent reconstruction replay]
    T --> E[Final comparative evaluation]
    E --> S[(SQLite evidence archive)]
    E --> F
    A -. Progress polling .-> F
    classDef lime fill:#ccff00,color:#10110e,stroke:#91b900
    classDef dark fill:#20231e,color:#f5f5f0,stroke:#00bfa5
    class U,E lime
    class F,A,M,V,R,J,C,T,S dark
```

### Experimental methodology

1. Establish a baseline by replaying the original prompt.
2. Generate semantic mutations and accept only valid, unique exact-span changes; use a rule-based fallback when no valid semantic edits are found.
3. Replay each variation under the configured model and generation settings.
4. Evaluate anonymized outputs using relevance, clarity, completeness and adherence, weighted equally.
5. Propose non-overlapping reconstruction edits with rationales and relevant experiment references.
6. Independently generate responses to the reconstruction, then compare all responses in a final evaluation round.
7. Preserve the best observed variation, even when the reconstruction performs worse.

**Score** = (relevance + clarity + completeness + adherence) / 4.

**Observed impact** = variation mean score âˆ’ baseline mean score. Positive values indicate improvement according to the evaluator, not proof of causal effects.

## 04 / A real investigation

Example recorded locally on 30 November 2026 using `gemini-3.5-flash-lite`. Four semantic mutations, six completed replays, two evaluation rounds and one replay per condition.

**Original prompt:** Explain artificial intelligence in great technical detail using simple language for a complete beginner. Keep it under 100 words and cover all major concepts.

**Expected result:** An accessible explanation using an everyday analogy, minimal jargon and fewer than 100 words.

| Experiment | Final judge score | Observed impact |
| --- | ---: | ---: |
| Original baseline | 91.25 | â€” |
| Remove technical-detail requirement | 95.00 | +3.75 |
| Remove beginner-friendly instruction | 60.00 | âˆ’31.25 |
| Remove word limit | 72.50 | âˆ’18.75 |
| Remove major-concepts requirement | 91.25 | 0.00 |
| Independent reconstruction replay | 83.75 | âˆ’7.50 |

```mermaid
xychart-beta
    title "One observed investigation â€” AI judge scores"
    x-axis [Baseline, EXP-001, EXP-002, EXP-003, EXP-004, Reconstruction]
    y-axis "Score" 0 --> 100
    bar [91.25, 95, 60, 72.5, 91.25, 83.75]
```

The best-scoring variation removed the technical-detail requirement. The reconstruction used the same wording but received a lower score in its independent replay. This illustrates variability and why an automatically rewritten prompt should not be declared superior without testing.

**Important:** This is a single illustrative case, not a benchmark or evidence of general performance. The AI judge also made inaccurate word-count assessments, and one output was truncated. Deterministic constraint checks and repeated trials are planned improvements.

## 05 / Why not just rewrite the prompt?

| Rewrite-only workflow | AUTOPSY approach |
| --- | --- |
| Propose a better instruction | Form a testable hypothesis |
| Change many instructions together | Isolate semantic spans |
| Return a rewritten prompt | Return replays, scores and rationales |
| Assume improvement | Retest and retain negative findings |

### Technology

React, TypeScript, Vite, React Flow (`@xyflow/react`), Monaco Editor, Motion, GSAP, Three.js and Lucide on the frontend; Python, FastAPI, Pydantic, Google Gen AI SDK and SQLite on the backend.

## 06 / Run locally

Prerequisites: Git, a Python version compatible with the pinned requirements, Node.js compatible with Vite, npm, and a Gemini API key with access to a supported generation model and structured JSON output.

```powershell
git clone https://github.com/oishipaul45-engineer/AUTOPSY.git
cd AUTOPSY/backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Create `backend/.env` locally (never commit it):

```dotenv
GEMINI_API_KEY=your_private_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Model availability depends on the account and provider. Use a compatible model if the example is unavailable.

Start the backend:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
```

In another terminal, from the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. API documentation: `http://127.0.0.1:8001/docs`. The frontend defaults to `http://127.0.0.1:8001`; set `VITE_API_URL` in a local frontend environment file when needed.

### API reference

| Method | Endpoint | Function |
| --- | --- | --- |
| GET | `/health` | Backend health |
| POST | `/api/v2/jobs` | Start investigation |
| GET | `/api/v2/jobs/{job_id}` | Poll progress and results |
| GET | `/api/v2/history` | List recent cases |
| GET | `/api/v2/history/{case_id}` | Retrieve a case |
| DELETE | `/api/v2/history/{case_id}` | Delete a case |

Example job request:

```json
{
  "prompt": "Explain AI in great technical detail using simple language.",
  "failed_output": "The answer was too technical.",
  "expected_result": "An accessible explanation with an everyday analogy.",
  "model": "gemini",
  "repeats": 1
}
```

## 07 / Research integrity and safety

- Scores are AI-assisted estimates, not objective ground truth.
- The same configured model currently generates and judges responses. Anonymization does not eliminate judge bias.
- Preliminary and final scores may differ; one replay cannot estimate variance or establish significance.
- Reconstruction is evaluated as a whole. Its individual edits are not independently verified.
- Outputs may truncate at 1024 tokens; the advanced engine limits replays to 15 plus auxiliary model calls.
- Prompt text and generated responses are sent to the configured provider and stored in the local archive. Avoid sensitive or confidential inputs.
- The archive and job API are not authenticated. Keep this prototype local until access controls and quota protections are implemented.

## 08 / Roadmap

- [x] Exact-span semantic mutations and controlled replay
- [x] Comparative AI evaluation and reconstruction retest
- [x] Persistent local evidence history and JSON case reports
- [ ] Deterministic constraint validation and truncation-aware scoring
- [ ] Repeated-trial uncertainty analysis and independent evaluators
- [ ] Reproducible benchmark suite and cross-model comparisons
- [ ] Authentication, rate limiting and production deployment

---

<div align="center">

**AUTOPSY.** â€” The anatomy of intelligence.

Built by [Oishi Paul](https://github.com/oishipaul45-engineer).

*Don't guess. Dissect. Experiment. Reconstruct.*

</div>
