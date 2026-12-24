# AgriQuant

Does the weather over the world's farmland say anything about next quarter's return on agriculture stocks?

AgriQuant is a pipeline I built to find out, and to learn statistical ML by doing it end to end: it collects daily weather for ten growing regions, crop yields for six countries and prices for a Shariah-screened set of agriculture equities, turns them into quarterly features, races five models against each other every quarter, and publishes the forecasts with their track record.

- Site: https://agriquant-web.onrender.com
- API: https://agriquant.onrender.com/docs

Both run on free tiers. The API sleeps when idle, so the first request can take up to a minute.

## What it found

So far, nothing that beats guessing. On the latest run (December 2026, 305 stock-quarters, 7 tickers) the best candidate scores an out-of-sample RMSE of 13.24 percentage points, against 13.37 for a model that predicts 0% for every stock every quarter. That gap is too small to mean anything. The winner is a Lasso that switched off all 232 of its features, which is the model reporting that it found no weather or yield signal worth betting on. The candidates that do use the features (Random Forest, XGBoost, LightGBM, OLS) all score worse than predicting 0%.

I kept that result on the site instead of tuning until something looked good. I did try: dozens of hyperparameter settings, weather as seasonal anomalies, the US corn belt alone, returns relative to the group. None of it separated from the do-nothing baseline. The reason is mostly arithmetic. Weather and yields are the same for every stock in a given quarter, so about 220 of the features are seen once per quarter, fewer than fifty times in total, while a typical quarterly return in this universe moves by more than ten points for reasons that have nothing to do with rain.

The [Model page](https://agriquant-web.onrender.com/model) explains each candidate, the walk-forward test, and what the latest run means in plain words. It reads its numbers from the API, so it changes when the champion does.

Nothing here is investment advice.

## How it works

```mermaid
flowchart LR
    subgraph Sources
        OM[Open-Meteo<br/>rain, temperature]
        NP[NASA POWER<br/>solar, humidity, wind]
        FAO[FAOSTAT<br/>crop yields]
        YF[Yahoo Finance<br/>daily prices]
        ZY[Zoya<br/>Shariah screen]
    end

    subgraph Supabase
        RAW[(raw_weather<br/>raw_yields<br/>raw_prices)]
        FEAT[(ml_features)]
        PRED[(ml_predictions<br/>ml_training_runs)]
        STORE[(Storage<br/>model + universe)]
    end

    OM --> RAW
    NP --> RAW
    FAO --> RAW
    YF --> RAW
    ZY --> STORE

    RAW -- quarterly transform --> FEAT
    FEAT -- walk-forward bake-off --> PRED
    FEAT -- champion refit --> STORE

    PRED --> API[FastAPI]
    RAW --> API
    STORE --> API
    API --> WEB[React site]
```

The backend is one FastAPI service with a scheduler inside it. Three jobs run on it:

| When (UTC) | Job | What it does |
|---|---|---|
| Every day, 02:00 | Daily fetch | New prices for each ticker in the universe, and the trailing 45 days of weather for every region. The window is re-asked each day because both weather sources publish late and revise. |
| Sunday, 01:00 | Shariah check | Re-screens every candidate ticker on Zoya. A ticker that turns compliant gets its price history fetched and triggers a retrain; one that fails drops out of the rankings. |
| Jan / Apr / Jul / Oct 1, 03:00 | Quarterly retrain | Rebuilds the feature table, runs the bake-off, refits the champion on everything, writes the forecasts for the new quarter and fills in the actual returns for the one that just closed. |

**Features.** One row per stock per quarter: 120 weather features (rainfall, temperature, humidity, solar radiation, wind, drought days and heat-stress days for each region, with lags), 100 crop-yield features (nine crops across six countries, lagged a full year because harvests compare to last year's harvest), a handful of market features (price level, volume, last quarter's return) and one identity column per stock so a single model can be trained on all of them.

**The bake-off.** OLS, Lasso, Random Forest, XGBoost and LightGBM are scored with walk-forward validation: train on the first 16 quarters, predict the 17th, absorb it, predict the 18th, and so on. No model is ever graded on a quarter it was allowed to see. The lowest average RMSE wins and makes the next quarter's forecasts. Every run is also scored against the predict-0 baseline, computed on the same folds.

**The universe.** Seven tickers at the moment: ADM, CALM, CTVA, INGR, LNN, TRMB, WFCF. It changes when the weekly screen changes its verdict.

## Layout

```
backend/
  etl/         extract_* (one per source), transform (quarterly features), load (Supabase upserts)
  ml/          train (bake-off, champion refit), predict
  scheduler/   the three jobs above
  api/         FastAPI app and routes: tickers, prices, weather, predictions, model, health
  db/          read queries, model and universe storage
frontend/
  src/pages/   Landing, Globe (deck.gl), Stocks, StockDetail, Model
render.yaml    Render Blueprint for the static site
```

## Running it locally

The backend needs a Supabase project with the tables shown in the diagram and a Storage bucket named `models`.

```bash
cd backend
python -m venv venv && source venv/bin/activate   # venv\Scripts\activate on Windows
pip install -r requirements.txt
# .env with SUPABASE_URL and SUPABASE_KEY
uvicorn api.main:app --reload
```

```bash
cd frontend
npm install
npm run dev        # talks to http://localhost:8000 unless VITE_BACKEND_URL is set
```

To point the local site at the hosted API, start it with `VITE_BACKEND_URL=https://agriquant.onrender.com`.

## Things that went wrong, and what they taught me

Most of what I learned came from the pipeline failing quietly.

For six months the humidity, solar and wind features were zeros. NASA POWER publishes a few days late and marks unpublished days with -999; the loader stored those as 0, and because the daily job only asked for yesterday, no later run ever came back to correct them. The fix was to keep missing values missing and to re-request a trailing window every day.

The site's baseline used to be the plain standard deviation of returns, which sits several points above what predict-0 scores on the walk-forward folds. Against that bar Random Forest looked like it had an edge. Scored like for like, the edge was never there.

A retrain once died at the exact moment the quarterly job fired, because the full FAOSTAT archive did not fit in 512 MB. A weekly Shariah check once triggered a retrain an hour before the daily fetch and took the service down with it. Yahoo once returned a stock's history with a reverse split applied twice. Each of these has a note on the Model page or a comment in the code where the fix lives.
