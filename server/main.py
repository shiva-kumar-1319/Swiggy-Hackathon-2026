from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from datetime import date
from typing import List, Optional
import os
from dotenv import load_dotenv

load_dotenv()

from models import (
    PredictDemandRequest,
    PredictDemandResponse,
    PersonalizeMenuRequest,
    PersonalizeMenuResponse,
    HealthResponse
)
from ai_engine import predict_demand, personalize_menu, generate_synthetic_orders

app = FastAPI(
    title="MessMate AI Engine",
    version="1.0.0",
    description="AI-powered demand forecasting and menu personalization for Swiggy MessMate"
)

# CORS middleware for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "https://*.vercel.app",
        "https://*.netlify.app"
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Load synthetic data at startup for personalization
orders_df, meals_df = generate_synthetic_orders()


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "service": "messmate-ai", "version": "1.0.0"}


@app.post("/predict-demand", response_model=PredictDemandResponse)
async def predict_demand_endpoint(request: PredictDemandRequest):
    """
    Predict meal demand for a hostel block on a specific date.
    
    Input: hostel_block, date, weather, exam_season, meal_type
    Output: predicted_meals (int), confidence (float 0-1)
    """
    try:
        # Convert string date to date object
        target_date = date.fromisoformat(request.date)
        result = predict_demand(
            hostel_block=request.hostel_block,
            target_date=target_date,
            weather=request.weather.value,
            exam_season=request.exam_season.value,
            meal_type=request.meal_type
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")


@app.post("/personalize-menu", response_model=PersonalizeMenuResponse)
async def personalize_menu_endpoint(request: PersonalizeMenuRequest):
    """
    Generate personalized meal recommendations for a user.
    
    Input: user_id, dietary_pref, budget_range, cuisine_preferences, excluded_ingredients, top_k
    Output: recommended_meals array with match scores and reasons
    """
    try:
        result = personalize_menu(
            user_id=request.user_id,
            dietary_pref=request.dietary_pref.value,
            budget_range=request.budget_range.value,
            cuisine_preferences=request.cuisine_preferences,
            excluded_ingredients=request.excluded_ingredients,
            top_k=request.top_k,
            orders_df=orders_df,
            meals_df=meals_df
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Personalization failed: {str(e)}")


# Legacy endpoints for backward compatibility
@app.get("/api/forecast/demand")
async def forecast_demand_legacy(hostel_block: str, meal_type: str, date_str: str = Query(..., alias="date")):
    """Legacy demand forecast endpoint"""
    try:
        target_date = date.fromisoformat(date_str)
        result = predict_demand(hostel_block, target_date, "sunny", "normal", meal_type)
        return {
            "hostel_block": result["hostel_block"],
            "meal_type": result["meal_type"],
            "date": result["date"],
            "predicted_meal_count": result["predicted_meals"],
            "confidence_score": result["confidence"],
            "model_version": result["model_version"]
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid request: {str(e)}")


@app.get("/api/recommend/menu")
async def recommend_menu_legacy(user_id: str):
    """Legacy menu recommendation endpoint"""
    try:
        # Default to veg, medium budget for backward compat
        result = personalize_menu(
            user_id=user_id,
            dietary_pref="veg",
            budget_range="2000-2500",
            orders_df=orders_df,
            meals_df=meals_df
        )
        return {
            "user_id": result["user_id"],
            "recommendations": [
                {"meal_id": r["meal_id"], "name": r["name"], "score": r["match_score"]}
                for r in result["recommended_meals"]
            ],
            "model_version": result["model_version"]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Recommendation failed: {str(e)}")


@app.post("/api/batch/optimize")
async def optimize_batch(hostel_block: str, time_slot: str, meal_ids: List[str]):
    """Batch delivery optimization endpoint"""
    return {
        "batch_id": f"batch_{hostel_block}_{time_slot}",
        "hostel_block": hostel_block,
        "time_slot": time_slot,
        "meal_ids": meal_ids,
        "estimated_meals": len(meal_ids),
        "route": ["restaurant", "hostel_pickup_point"],
        "partner_assigned": None
    }


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)