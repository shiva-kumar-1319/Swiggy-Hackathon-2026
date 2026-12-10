from pydantic import BaseModel, Field, field_validator, ConfigDict
from typing import List, Optional, Dict, Any
from enum import Enum


class WeatherCondition(str, Enum):
    """Weather conditions that affect meal demand"""
    SUNNY = "sunny"
    CLOUDY = "cloudy"
    RAINY = "rainy"
    STORMY = "stormy"
    HOT = "hot"
    COLD = "cold"


class ExamSeasonStatus(str, Enum):
    """Exam season status"""
    NORMAL = "normal"
    EXAMS = "exams"
    PRE_EXAMS = "pre_exams"
    POST_EXAMS = "post_exams"


class DietaryPreference(str, Enum):
    """User dietary preferences"""
    VEG = "veg"
    NON_VEG = "non_veg"
    VEGAN = "vegan"


class BudgetRange(str, Enum):
    """Budget range categories"""
    LOW = "1500-2000"
    MEDIUM = "2000-2500"
    HIGH = "2500-3000"


# Request Models

class PredictDemandRequest(BaseModel):
    """Request model for demand prediction endpoint"""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "hostel_block": "Block A",
                "date": "2024-12-15",
                "weather": "sunny",
                "exam_season": "exams",
                "meal_type": "lunch"
            }
        }
    )
    
    hostel_block: str = Field(..., description="Hostel block identifier (e.g., Block A)")
    date: str = Field(..., description="Date for prediction (YYYY-MM-DD)")
    weather: WeatherCondition = Field(default=WeatherCondition.SUNNY, description="Weather condition")
    exam_season: ExamSeasonStatus = Field(default=ExamSeasonStatus.NORMAL, description="Exam season status")
    meal_type: str = Field(default="lunch", description="Meal type: lunch or dinner")

    @field_validator('hostel_block')
    @classmethod
    def validate_hostel_block(cls, v: str) -> str:
        valid_blocks = ['Block A', 'Block B', 'Block C', 'Block D', 'Block E', 
                        'Block F', 'Block G', 'Block H', 'Block I', 'Block J']
        if v not in valid_blocks:
            raise ValueError(f'Invalid hostel block. Must be one of: {valid_blocks}')
        return v

    @field_validator('meal_type')
    @classmethod
    def validate_meal_type(cls, v: str) -> str:
        if v.lower() not in ['lunch', 'dinner']:
            raise ValueError('meal_type must be "lunch" or "dinner"')
        return v.lower()

    @field_validator('date')
    @classmethod
    def validate_date(cls, v: str) -> str:
        # Validate date format YYYY-MM-DD
        try:
            from datetime import datetime
            datetime.strptime(v, '%Y-%m-%d')
        except ValueError:
            raise ValueError('date must be in YYYY-MM-DD format')
        return v


class PersonalizeMenuRequest(BaseModel):
    """Request model for menu personalization endpoint"""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "user_id": "user_123",
                "dietary_pref": "veg",
                "budget_range": "2000-2500",
                "cuisine_preferences": ["north-indian", "south-indian"],
                "excluded_ingredients": ["paneer"],
                "top_k": 10
            }
        }
    )
    
    user_id: str = Field(..., description="Unique user identifier")
    dietary_pref: DietaryPreference = Field(..., description="User dietary preference")
    budget_range: BudgetRange = Field(..., description="User budget range")
    cuisine_preferences: Optional[List[str]] = Field(default=None, description="Preferred cuisine types")
    excluded_ingredients: Optional[List[str]] = Field(default=None, description="Ingredients to exclude")
    top_k: int = Field(default=10, ge=1, le=20, description="Number of recommendations to return")


# Response Models

class PredictDemandResponse(BaseModel):
    """Response model for demand prediction"""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "hostel_block": "Block A",
                "date": "2024-12-15",
                "meal_type": "lunch",
                "predicted_meals": 52,
                "confidence": 0.87,
                "factors": {
                    "base_demand": 45,
                    "exam_boost": 8,
                    "weather_factor": 0,
                    "weekend_factor": 0
                },
                "model_version": "statistical-v1"
            }
        }
    )
    
    hostel_block: str
    date: str
    meal_type: str
    predicted_meals: int = Field(..., ge=0, description="Predicted number of meals")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score (0-1)")
    factors: Dict[str, Any] = Field(default_factory=dict, description="Contributing factors")
    model_version: str = Field(default="statistical-v1", description="Model version used")


class RecommendedMeal(BaseModel):
    """Individual meal recommendation"""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "meal_id": "meal_1",
                "name": "Paneer Butter Masala with Naan",
                "cuisine_type": "north-indian",
                "price": 180,
                "hygiene_score": 4.8,
                "nutrition_info": {"calories": 650, "protein": 22},
                "available_slots": ["12:00", "13:00", "19:00", "20:00"],
                "match_score": 0.92,
                "match_reasons": ["Matches vegetarian preference", "Within budget", "High hygiene score"]
            }
        }
    )
    
    meal_id: str
    name: str
    cuisine_type: str
    price: int
    hygiene_score: float
    nutrition_info: Optional[Dict[str, Any]] = None
    available_slots: List[str] = Field(default_factory=list)
    match_score: float = Field(..., ge=0.0, le=1.0, description="Personalization match score")
    match_reasons: List[str] = Field(default_factory=list, description="Why this meal was recommended")


class PersonalizeMenuResponse(BaseModel):
    """Response model for menu personalization"""
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "user_id": "user_123",
                "recommended_meals": [
                    {
                        "meal_id": "meal_1",
                        "name": "Paneer Butter Masala with Naan",
                        "cuisine_type": "north-indian",
                        "price": 180,
                        "hygiene_score": 4.8,
                        "nutrition_info": {"calories": 650, "protein": 22},
                        "available_slots": ["12:00", "13:00", "19:00", "20:00"],
                        "match_score": 0.92,
                        "match_reasons": ["Matches vegetarian preference", "Within budget", "High hygiene score"]
                    }
                ],
                "total_count": 10,
                "dietary_filter_applied": "veg",
                "budget_filter_applied": "2000-2500",
                "model_version": "hybrid-cf-v1"
            }
        }
    )
    
    user_id: str
    recommended_meals: List[RecommendedMeal]
    total_count: int
    dietary_filter_applied: str
    budget_filter_applied: str
    model_version: str = Field(default="hybrid-cf-v1", description="Model version used")


class HealthResponse(BaseModel):
    """Health check response"""
    model_config = ConfigDict(
        json_schema_extra={"example": {"status": "healthy", "service": "messmate-ai", "version": "1.0.0"}}
    )
    
    status: str
    service: str
    version: str = "1.0.0"