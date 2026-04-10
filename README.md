# AbroadIQ

AI-powered study abroad intelligence platform for university students.

AbroadIQ scrapes exchange program pages, visa requirement sites, cost-of-living databases, student blogs, and Reddit threads, then builds personalized study abroad recommendations with budget estimates, quality-scored advice, and voice-narrated city guides.

## Architecture

```
┌─────────────┐     ┌──────────────────────────────────────────────┐
│  Next.js 14  │────▶│              Flask API (:8000)                │
│  Frontend    │     │                                              │
│  (:3000)     │     │  ┌─────────┐  ┌──────────┐  ┌───────────┐  │
│              │     │  │ Scraper  │  │ MoE      │  │ LLM-as-   │  │
│  App Router  │     │  │ Engine   │  │ Router   │  │ Judge     │  │
│  Tailwind    │     │  └────┬────┘  └────┬─────┘  └─────┬─────┘  │
│  Framer      │     │       │            │              │         │
│  Motion      │     │  ┌────▼────────────▼──────────────▼─────┐  │
│              │     │  │         Recommendation Engine         │  │
└─────────────┘     │  └──────────────────┬────────────────────┘  │
                    │                     │                        │
                    │  ┌──────────┐  ┌────▼────┐  ┌────────────┐  │
                    │  │ FAISS /  │  │ MongoDB │  │ ElevenLabs │  │
                    │  │ PgVector │  │         │  │ TTS        │  │
                    │  └──────────┘  └─────────┘  └────────────┘  │
                    │                                              │
                    │  ┌──────────┐  ┌──────────┐  ┌───────────┐  │
                    │  │ MLFlow   │  │ RAGAS    │  │ FastMCP   │  │
                    │  │ Tracking │  │ Eval     │  │ Server    │  │
                    │  └──────────┘  └──────────┘  └───────────┘  │
                    └──────────────────────────────────────────────┘
```

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, Framer Motion |
| Backend API | Flask + FastMCP |
| LLM Orchestration | LangChain |
| Vector Store | FAISS (dev) / PgVector (prod) |
| Document Store | MongoDB |
| Experiment Tracking | MLFlow |
| Evaluation | RAGAS framework |
| MoE Routing | Custom content-adaptive router |
| LLM-as-Judge | Quality gate before recommendation delivery |
| Voice | ElevenLabs API |

## Quick Start

### Prerequisites

- Python 3.11+
- Node.js 18+
- MongoDB (running locally or via Docker)
- Docker & Docker Compose (optional, for full stack)

### 1. Environment Setup

```bash
cd abroadiq
cp .env .env.local  # Edit with your API keys
```

Set your API keys in `.env`:
- `OPENAI_API_KEY` (required)
- `ANTHROPIC_API_KEY` (for judge model)
- `ELEVENLABS_API_KEY` (for audio guides)

### 2. Start Infrastructure (Docker)

```bash
docker-compose up -d mongodb postgres mlflow
```

### 3. Backend

```bash
cd backend
pip install -r requirements.txt
python app.py
```

Flask API runs on http://localhost:8000

### 4. Frontend

```bash
cd frontend
npm install
npm run dev
```

Next.js runs on http://localhost:3000

### 5. Seed Sample Data

```bash
python scripts/seed_sources.py
```

### 6. Run Initial Scrape (optional)

```bash
python scripts/run_initial_scrape.py
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/scrape` | Trigger source scraping |
| GET | `/api/programs` | List/filter exchange programs |
| POST | `/api/recommend` | Get personalized recommendations |
| POST | `/api/search` | Semantic search knowledge base |
| POST | `/api/compare` | Side-by-side destination comparison |
| POST | `/api/voice` | Generate audio city guide |
| GET | `/api/eval` | RAGAS evaluation metrics |
| POST | `/api/user/profile` | Save/update student profile |

## Frontend Pages

- **/** — Landing page with profile onboarding wizard
- **/explore** — Interactive world map + destination card grid
- **/recommend** — AI-powered personalized recommendations
- **/compare** — Side-by-side destination comparison
- **/destination/[slug]** — Full city deep-dive profile
- **/search** — Semantic search across all sources
- **/budget** — Interactive cost calculator
- **/guides** — Audio city guides (ElevenLabs)
- **/analytics** — RAGAS quality metrics dashboard

## Configuration

All configuration is in a single `.env` file. Key settings:

- **LLM**: `PRIMARY_LLM_MODEL`, `JUDGE_LLM_MODEL`, `MOE_STRATEGY`
- **Vector Store**: `VECTOR_STORE` (faiss or pgvector)
- **Scraping**: `SCRAPE_MAX_CONCURRENT`, `SCRAPE_USE_PLAYWRIGHT`
- **Evaluation**: `RAGAS_ENABLED`, `RAGAS_METRICS`
- **Voice**: `ELEVENLABS_API_KEY`, `ELEVENLABS_DEFAULT_VOICE_ID`

## MoE Router Strategies

- **content_adaptive** (default): Routes tasks to optimal LLM based on type and complexity
- **round_robin**: Even distribution across models (for testing)
- **cost_optimized**: Cheapest model first, escalates if judge scores low

## Project Structure

```
abroadiq/
├── .env                    # Single config file
├── docker-compose.yml      # Infrastructure services
├── backend/
│   ├── app.py             # Flask entry point
│   ├── config.py          # Typed config from .env
│   ├── api/               # REST API routes
│   ├── core/              # Intelligence layer
│   │   ├── scraper.py     # Multi-source scraper
│   │   ├── source_parsers/ # Domain-specific parsers
│   │   ├── chunker.py     # Text splitting
│   │   ├── embedder.py    # Embedding generation
│   │   ├── vectorstore.py # FAISS/PgVector
│   │   ├── moe_router.py  # Mixture-of-Experts
│   │   ├── summarizer.py  # LangChain chains
│   │   ├── recommender.py # Recommendation engine
│   │   ├── llm_judge.py   # Quality gate
│   │   ├── ragas_eval.py  # Evaluation pipeline
│   │   └── mlflow_logger.py
│   ├── db/                # MongoDB + PgVector
│   ├── mcp/               # FastMCP server
│   └── utils/             # ElevenLabs, budget calc
├── frontend/
│   ├── app/               # Next.js App Router pages
│   ├── components/        # React components
│   └── lib/               # API client, types, utils
└── scripts/               # Seed, scrape, eval scripts
```
