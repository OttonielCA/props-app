# NBA Player Props Betting App

This is a web application to identify and surface positive expected value (+EV) NBA player prop bets.

## Prerequisites

- Node.js & npm
- Python 3.8+
- [TheOddsAPI](https://theoddsapi.com) API Key (Free)

## Setup

### 1. Backend (Python/FastAPI)

Navigate to the `backend` directory:
```bash
cd backend
```

Create a virtual environment and activate it:
```bash
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

Install dependencies:
```bash
pip install -r requirements.txt
```

**Configuration**:
Rename `.env.example` to `.env` and add your API key:
```bash
cp .env.example .env
# Edit .env and set ODDS_API_KEY=your_key_here
```

Run the server:
```bash
uvicorn main:app --reload
```
The API will be available at `http://localhost:8000`.

### 2. Frontend (Next.js)

Navigate to the `frontend` directory:
```bash
cd frontend
```

Install dependencies (if not already done):
```bash
npm install
```

Run the development server:
```bash
npm run dev
```
The app will be available at `http://localhost:3000`.

## Architecture

- **Backend**: Fetches odds from TheOddsAPI and player stats from `nba_api`. It calculates the Projected Mean using weighted recent averages, determines True Probability using Poisson distribution, and computes Expected Value (EV).
- **Frontend**: A Next.js dashboard that displays the opportunities in a sortable table with visual indicators for Edge %.
