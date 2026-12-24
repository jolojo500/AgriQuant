from fastapi import APIRouter, HTTPException
from db.queries import read_predictions
from ml.predict import predict_next_quarter
from etl.extract_prices import load_halal_universe
from api.schemas import PredictionResponse, PredictionHistoryResponse, PredictionRecord, RankingsResponse, RankingRecord, ReliabilityRecord, ReliabilityResponse

router = APIRouter()


def _only_current_universe(df):
    """
    ml_predictions keeps the rows of tickers that left the halal universe
    (history stays valid, /predictions/{ticker} still serves it). Leaderboards
    are about the stocks the model covers today.
    """
    tickers = {s["ticker"] for s in load_halal_universe()}
    return df[df["ticker"].isin(tickers)].copy()

@router.get("/predict/{ticker}/{quarter}", response_model=PredictionResponse)
def predict(ticker: str, quarter: str):
    """
    Runs a prediction for ticker at given quarter.
    ex: /predict/CTVA/2024Q3 → predicts 2024Q4 return
    """
    try:
        result = predict_next_quarter(ticker.upper(), quarter)
        return PredictionResponse(**result)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/predictions/{ticker}", response_model=PredictionHistoryResponse)
def get_prediction_history(ticker: str):
    """
    Returns prediction history vs actual returns for one ticker.
    Used for the machine's performance chart.
    """
    df = read_predictions(ticker=ticker.upper())

    if df.empty:
        raise HTTPException(status_code=404, detail=f"No predictions for {ticker}")

    return PredictionHistoryResponse(
        ticker=ticker.upper(),
        predictions=[
            PredictionRecord(**record)
            for record in df[[
                "quarter",
                "predicted_return",
                "actual_return",
                "model_version",
                "created_at"
            ]].to_dict(orient="records")
        ]
    )


@router.get("/rankings", response_model=RankingsResponse)
def get_rankings():
    """
    Returns all tickers ranked by predicted return for the latest quarter.
    Used for the 'best stocks' leaderboard (stocks with best reliability of our predicitons).
    """
    df = read_predictions()
    if not df.empty:
        df = _only_current_universe(df)

    if df.empty:
        return RankingsResponse(rankings=[])

    # One leaderboard = one quarter. A ticker whose newest forecast is for an
    # older quarter would otherwise sit in the ranking with a stale number.
    df = df[df["quarter"] == df["quarter"].max()]

    # Latest = highest predicted quarter per ticker. created_at only breaks ties:
    # bulk backfills stamp every row with the same timestamp, so sorting on it
    # alone made the pick arbitrary (and flicker between requests).
    latest = (
        df.sort_values(["quarter", "created_at"], ascending=False)
        .groupby("ticker")
        .first()
        .reset_index()
        .sort_values("predicted_return", ascending=False)
    )

    return RankingsResponse(
        rankings=[
            RankingRecord(**record)
            for record in latest[[
                "ticker",
                "predicted_return",
                "quarter",
                "model_version"
            ]].to_dict(orient="records")
        ]
    )

@router.get("/reliability", response_model=ReliabilityResponse)
def get_reliability():
    """
    Ranks tickers by direction accuracy 
    (% of closed quarters where predicted sign == actual sign).
    Only counts quarters where actual_return is not null.
    """
    df = read_predictions()  # all tickers
    if not df.empty:
        df = _only_current_universe(df)
        df = df.dropna(subset=["actual_return"])
    
    if df.empty:
        return ReliabilityResponse(rankings=[])

    df["correct_direction"] = (
        df["predicted_return"].apply(lambda x: 1 if x >= 0 else -1) ==
        df["actual_return"].apply(lambda x: 1 if x >= 0 else -1)
    )

    reliability = (
        df.groupby("ticker")
        .agg(
            direction_accuracy=("correct_direction", "mean"),
            n_predictions=("correct_direction", "count"),
        )
        .reset_index()
        .sort_values("direction_accuracy", ascending=False)
    )

    return ReliabilityResponse(
        rankings=[ReliabilityRecord(**r) for r in reliability.to_dict(orient="records")]
    )