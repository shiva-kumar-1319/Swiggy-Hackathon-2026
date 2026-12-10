import pytest
import pandas as pd
import numpy as np
import sys
import os
from datetime import date, timedelta
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from ai_engine import (
    DemandForecaster, 
    MenuPersonalizer, 
    generate_synthetic_training_data,
    generate_synthetic_orders,
    predict_demand,
    personalize_menu,
    _build_recommendation
)
from models import (
    PredictDemandRequest,
    PredictDemandResponse,
    PersonalizeMenuRequest,
    PersonalizeMenuResponse,
    DietaryPreference,
    BudgetRange,
    WeatherCondition,
    ExamSeasonStatus,
    RecommendedMeal
)
from main import app


# Fixtures
@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def sample_orders_df():
    orders_df, meals_df = generate_synthetic_orders()
    return orders_df


@pytest.fixture
def sample_meals_df():
    orders_df, meals_df = generate_synthetic_orders()
    return meals_df


# Model Validation Tests
class TestPydanticModels:
    def test_predict_demand_request_valid(self):
        req = PredictDemandRequest(
            hostel_block="Block A",
            date="2024-12-15",
            weather=WeatherCondition.SUNNY,
            exam_season=ExamSeasonStatus.EXAMS,
            meal_type="lunch"
        )
        assert req.hostel_block == "Block A"
        assert req.meal_type == "lunch"
        assert req.date == "2024-12-15"

    def test_predict_demand_request_invalid_hostel(self):
        with pytest.raises(ValueError, match="Invalid hostel block"):
            PredictDemandRequest(
                hostel_block="Invalid Block",
                date="2024-12-15"
            )

    def test_predict_demand_request_invalid_meal_type(self):
        with pytest.raises(ValueError, match="must be \"lunch\" or \"dinner\""):
            PredictDemandRequest(
                hostel_block="Block A",
                date="2024-12-15",
                meal_type="breakfast"
            )

    def test_predict_demand_request_defaults(self):
        req = PredictDemandRequest(
            hostel_block="Block A",
            date="2024-12-15"
        )
        assert req.weather == WeatherCondition.SUNNY
        assert req.exam_season == ExamSeasonStatus.NORMAL
        assert req.meal_type == "lunch"

    def test_personalize_menu_request_valid(self):
        req = PersonalizeMenuRequest(
            user_id="user_123",
            dietary_pref=DietaryPreference.VEG,
            budget_range=BudgetRange.MEDIUM,
            cuisine_preferences=["north-indian", "south-indian"],
            excluded_ingredients=["paneer"],
            top_k=10
        )
        assert req.dietary_pref == DietaryPreference.VEG
        assert req.budget_range == BudgetRange.MEDIUM
        assert req.top_k == 10

    def test_personalize_menu_request_defaults(self):
        req = PersonalizeMenuRequest(
            user_id="user_123",
            dietary_pref=DietaryPreference.NON_VEG,
            budget_range=BudgetRange.HIGH
        )
        assert req.cuisine_preferences is None
        assert req.excluded_ingredients is None
        assert req.top_k == 10

    def test_personalize_menu_request_top_k_bounds(self):
        with pytest.raises(ValueError):
            PersonalizeMenuRequest(
                user_id="user_123",
                dietary_pref=DietaryPreference.VEG,
                budget_range=BudgetRange.LOW,
                top_k=0
            )
        with pytest.raises(ValueError):
            PersonalizeMenuRequest(
                user_id="user_123",
                dietary_pref=DietaryPreference.VEG,
                budget_range=BudgetRange.LOW,
                top_k=21
            )


# Demand Prediction Tests
class TestDemandPrediction:
    def test_predict_demand_returns_int(self):
        result = predict_demand("Block A", date(2024, 12, 15))
        assert isinstance(result["predicted_meals"], int)
        assert result["predicted_meals"] >= 0

    def test_predict_demand_confidence_range(self):
        result = predict_demand("Block A", date(2024, 12, 15))
        assert 0.0 <= result["confidence"] <= 1.0

    def test_predict_demand_all_hostel_blocks(self):
        blocks = ['Block A', 'Block B', 'Block C', 'Block D', 'Block E']
        for block in blocks:
            result = predict_demand(block, date(2024, 12, 15))
            assert result["predicted_meals"] > 0
            assert result["hostel_block"] == block

    def test_predict_demand_exam_season_boost(self):
        normal = predict_demand("Block A", date(2024, 6, 15), exam_season="normal")
        exams = predict_demand("Block A", date(2024, 6, 15), exam_season="exams")
        assert exams["predicted_meals"] >= normal["predicted_meals"]

    def test_predict_demand_weekend_reduction(self):
        # Monday
        monday = predict_demand("Block A", date(2024, 12, 16))  # Monday
        # Saturday
        saturday = predict_demand("Block A", date(2024, 12, 21))  # Saturday
        assert saturday["predicted_meals"] <= monday["predicted_meals"]

    def test_predict_demand_weather_impact(self):
        sunny = predict_demand("Block A", date(2024, 12, 15), weather="sunny")
        rainy = predict_demand("Block A", date(2024, 12, 15), weather="rainy")
        stormy = predict_demand("Block A", date(2024, 12, 15), weather="stormy")
        assert sunny["predicted_meals"] >= rainy["predicted_meals"]
        assert rainy["predicted_meals"] >= stormy["predicted_meals"]

    def test_predict_demand_meal_type(self):
        lunch = predict_demand("Block A", date(2024, 12, 15), meal_type="lunch")
        dinner = predict_demand("Block A", date(2024, 12, 15), meal_type="dinner")
        assert dinner["predicted_meals"] <= lunch["predicted_meals"]

    def test_predict_demand_response_structure(self):
        result = predict_demand("Block A", date(2024, 12, 15))
        assert "hostel_block" in result
        assert "date" in result
        assert "meal_type" in result
        assert "predicted_meals" in result
        assert "confidence" in result
        assert "factors" in result
        assert "model_version" in result

    def test_predict_demand_factors_present(self):
        result = predict_demand("Block A", date(2024, 12, 15), exam_season="exams")
        factors = result["factors"]
        assert "base_demand" in factors
        assert "exam_boost" in factors
        assert "weather_factor" in factors
        assert "weekend_factor" in factors
        assert "holiday_factor" in factors


# Menu Personalization Tests
class TestMenuPersonalization:
    def test_personalize_menu_returns_list(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="2000-2500",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        assert isinstance(result["recommended_meals"], list)
        assert len(result["recommended_meals"]) > 0

    def test_personalize_menu_dietary_filtering_veg(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="2500-3000",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        for meal in result["recommended_meals"]:
            assert meal["cuisine_type"] in ["north-indian", "south-indian", "chinese", "healthy"]
            # Should not have non-veg meals
            assert meal["dietary_pref"] != "non_veg" or meal["dietary_pref"] in ["veg", "vegan"]

    def test_personalize_menu_dietary_filtering_vegan(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="vegan",
            budget_range="2500-3000",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        for meal in result["recommended_meals"]:
            assert meal["dietary_pref"] == "vegan"

    def test_personalize_menu_dietary_filtering_non_veg(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="non_veg",
            budget_range="2500-3000",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        # Non-veg users can see all meals
        assert len(result["recommended_meals"]) > 0

    def test_personalize_menu_budget_constraints(self, sample_orders_df, sample_meals_df):
        # Low budget
        result_low = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="1500-2000",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        for meal in result_low["recommended_meals"]:
            assert meal["price"] <= 180

        # High budget
        result_high = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="2500-3000",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        for meal in result_high["recommended_meals"]:
            assert meal["price"] <= 250

    def test_personalize_menu_match_score_range(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="2000-2500",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        for meal in result["recommended_meals"]:
            assert 0.0 <= meal["match_score"] <= 1.0

    def test_personalize_menu_match_reasons(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="2000-2500",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        for meal in result["recommended_meals"]:
            assert "match_reasons" in meal
            assert isinstance(meal["match_reasons"], list)
            assert len(meal["match_reasons"]) > 0

    def test_personalize_menu_cuisine_preference(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="2000-2500",
            cuisine_preferences=["north-indian"],
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        for meal in result["recommended_meals"]:
            assert meal["cuisine_type"] == "north-indian"

    def test_personalize_menu_excluded_ingredients(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="2000-2500",
            excluded_ingredients=["paneer"],
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        for meal in result["recommended_meals"]:
            assert "paneer" not in meal["name"].lower()

    def test_personalize_menu_top_k_limit(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_1",
            dietary_pref="veg",
            budget_range="2000-2500",
            top_k=3,
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        assert len(result["recommended_meals"]) <= 3

    def test_personalize_menu_response_structure(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="user_123",
            dietary_pref="veg",
            budget_range="2000-2500",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        assert "user_id" in result
        assert "recommended_meals" in result
        assert "total_count" in result
        assert "dietary_filter_applied" in result
        assert "budget_filter_applied" in result
        assert "model_version" in result

    def test_personalize_menu_new_user_cold_start(self, sample_orders_df, sample_meals_df):
        result = personalize_menu(
            user_id="nonexistent_user",
            dietary_pref="veg",
            budget_range="2000-2500",
            orders_df=sample_orders_df,
            meals_df=sample_meals_df
        )
        assert len(result["recommended_meals"]) > 0
        # Should recommend high hygiene score meals
        for meal in result["recommended_meals"]:
            assert meal["hygiene_score"] >= 4.0


# AI Engine Core Tests
class TestDemandForecaster:
    def test_model_creation(self):
        forecaster = DemandForecaster()
        assert forecaster.model is not None
        assert forecaster.sequence_length == 14
        assert forecaster.n_features == 6

    def test_synthetic_data_generation(self):
        df = generate_synthetic_training_data(n_days=30)
        assert len(df) == 30 * 3  # 3 hostel blocks
        assert 'orders' in df.columns
        assert 'hostel_block' in df.columns
        assert df['orders'].min() >= 10
        assert df['orders'].max() <= 100

    def test_feature_preparation(self):
        forecaster = DemandForecaster()
        df = generate_synthetic_training_data(n_days=20)
        features = forecaster.prepare_features(df)
        assert features.shape[1] == 6
        assert features.shape[0] == len(df)

    def test_sequence_creation(self):
        forecaster = DemandForecaster(sequence_length=7)
        df = generate_synthetic_training_data(n_days=20)
        features = forecaster.prepare_features(df)
        X, y = forecaster.create_sequences(features)
        assert X.shape[1] == 7
        assert X.shape[2] == 6
        assert len(y) == len(X)

    def test_training_runs(self):
        forecaster = DemandForecaster(sequence_length=7)
        df = generate_synthetic_training_data(n_days=30)
        forecaster.train(df, epochs=2, batch_size=8)
        assert forecaster.model is not None


class TestMenuPersonalizer:
    def test_model_creation(self):
        personalizer = MenuPersonalizer()
        assert personalizer.model is not None
        assert personalizer.n_neighbors == 10

    def test_meal_feature_preparation(self, sample_meals_df):
        personalizer = MenuPersonalizer()
        features = personalizer.prepare_meal_features(sample_meals_df)
        assert features.shape[0] == len(sample_meals_df)
        assert features.shape[1] > 0

    def test_user_meal_matrix(self, sample_orders_df, sample_meals_df):
        personalizer = MenuPersonalizer()
        # Get ratings from orders
        ratings_df = sample_orders_df[['user_id', 'meal_id', 'rating']].copy()
        matrix = personalizer.prepare_user_meal_matrix(ratings_df, sample_meals_df)
        assert matrix.shape[1] == len(sample_meals_df)


class TestSyntheticData:
    def test_generate_synthetic_orders_count(self):
        orders_df, meals_df = generate_synthetic_orders(1000)
        assert len(orders_df) == 1000
        assert len(meals_df) == 10

    def test_generate_synthetic_orders_columns(self):
        orders_df, meals_df = generate_synthetic_orders(100)
        assert 'order_id' in orders_df.columns
        assert 'user_id' in orders_df.columns
        assert 'meal_id' in orders_df.columns
        assert 'rating' in orders_df.columns
        assert 'date' in orders_df.columns

    def test_generate_synthetic_meals_structure(self):
        orders_df, meals_df = generate_synthetic_orders(100)
        assert 'id' in meals_df.columns
        assert 'name' in meals_df.columns
        assert 'cuisine_type' in meals_df.columns
        assert 'price' in meals_df.columns
        assert 'dietary_pref' in meals_df.columns
        assert 'hygiene_score' in meals_df.columns
        assert 'nutrition_info' in meals_df.columns
        assert 'available_slots' in meals_df.columns


# API Endpoint Tests
class TestAPIEndpoints:
    def test_health_check(self, client):
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["service"] == "messmate-ai"

    def test_predict_demand_endpoint_valid(self, client):
        payload = {
            "hostel_block": "Block A",
            "date": "2024-12-15",
            "weather": "sunny",
            "exam_season": "exams",
            "meal_type": "lunch"
        }
        response = client.post("/predict-demand", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert "predicted_meals" in data
        assert isinstance(data["predicted_meals"], int)
        assert data["predicted_meals"] >= 0
        assert 0.0 <= data["confidence"] <= 1.0

    def test_predict_demand_endpoint_invalid_hostel(self, client):
        payload = {
            "hostel_block": "Invalid Block",
            "date": "2024-12-15"
        }
        response = client.post("/predict-demand", json=payload)
        assert response.status_code == 422  # Validation error

    def test_predict_demand_endpoint_invalid_meal_type(self, client):
        payload = {
            "hostel_block": "Block A",
            "date": "2024-12-15",
            "meal_type": "breakfast"
        }
        response = client.post("/predict-demand", json=payload)
        assert response.status_code == 422

    def test_personalize_menu_endpoint_valid(self, client):
        payload = {
            "user_id": "user_123",
            "dietary_pref": "veg",
            "budget_range": "2000-2500",
            "cuisine_preferences": ["north-indian"],
            "excluded_ingredients": ["paneer"],
            "top_k": 5
        }
        response = client.post("/personalize-menu", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert "recommended_meals" in data
        assert isinstance(data["recommended_meals"], list)
        assert len(data["recommended_meals"]) <= 5
        assert data["dietary_filter_applied"] == "veg"
        assert data["budget_filter_applied"] == "2000-2500"

    def test_personalize_menu_endpoint_minimal(self, client):
        payload = {
            "user_id": "user_123",
            "dietary_pref": "non_veg",
            "budget_range": "1500-2000"
        }
        response = client.post("/personalize-menu", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert "recommended_meals" in data
        assert len(data["recommended_meals"]) <= 10  # default top_k

    def test_personalize_menu_endpoint_invalid_dietary(self, client):
        payload = {
            "user_id": "user_123",
            "dietary_pref": "invalid",
            "budget_range": "2000-2500"
        }
        response = client.post("/personalize-menu", json=payload)
        assert response.status_code == 422

    def test_personalize_menu_endpoint_invalid_budget(self, client):
        payload = {
            "user_id": "user_123",
            "dietary_pref": "veg",
            "budget_range": "invalid"
        }
        response = client.post("/personalize-menu", json=payload)
        assert response.status_code == 422

    def test_personalize_menu_endpoint_top_k_bounds(self, client):
        # Test top_k=0 (invalid)
        payload = {
            "user_id": "user_123",
            "dietary_pref": "veg",
            "budget_range": "2000-2500",
            "top_k": 0
        }
        response = client.post("/personalize-menu", json=payload)
        assert response.status_code == 422

    def test_legacy_forecast_endpoint(self, client):
        response = client.get("/api/forecast/demand?hostel_block=Block A&meal_type=lunch&date=2024-12-15")
        assert response.status_code == 200
        data = response.json()
        assert "predicted_meal_count" in data
        assert "confidence_score" in data

    def test_legacy_recommend_endpoint(self, client):
        response = client.get("/api/recommend/menu?user_id=user_123")
        assert response.status_code == 200
        data = response.json()
        assert "recommendations" in data


# Integration Tests
class TestIntegration:
    def test_full_training_pipeline(self):
        df = generate_synthetic_training_data(n_days=40)
        forecaster = DemandForecaster(sequence_length=7)
        forecaster.train(df, epochs=2, batch_size=8)

        recent = df.tail(10)
        pred = forecaster.predict(recent)
        assert 'predicted_meal_count' in pred
        assert 'confidence_score' in pred
        assert pred['predicted_meal_count'] >= 0
        assert 0 <= pred['confidence_score'] <= 1

    def test_build_recommendation(self):
        meal = pd.Series({
            'id': 'meal_1',
            'name': 'Test Meal',
            'cuisine_type': 'north-indian',
            'price': 180,
            'hygiene_score': 4.8,
            'nutrition_info': {'calories': 500, 'protein': 20},
            'available_slots': ['12:00', '19:00']
        })
        rec = _build_recommendation(meal, 0.9, ["Reason 1", "Reason 2"])
        assert rec["meal_id"] == "meal_1"
        assert rec["name"] == "Test Meal"
        assert rec["match_score"] == 0.9
        assert rec["match_reasons"] == ["Reason 1", "Reason 2"]
        assert rec["nutrition_info"]["calories"] == 500


if __name__ == "__main__":
    pytest.main([__file__, "-v"])