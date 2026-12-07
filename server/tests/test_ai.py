import pytest
import pandas as pd
import numpy as np
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from ai_engine import DemandForecaster, MenuPersonalizer, generate_synthetic_training_data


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
        assert features.shape[1] == 6  # 6 features
        assert features.shape[0] == len(df)

    def test_sequence_creation(self):
        forecaster = DemandForecaster(sequence_length=7)
        df = generate_synthetic_training_data(n_days=20)
        features = forecaster.prepare_features(df)
        X, y = forecaster.create_sequences(features)
        assert X.shape[1] == 7  # sequence_length
        assert X.shape[2] == 6  # n_features
        assert len(y) == len(X)

    def test_training_runs(self):
        forecaster = DemandForecaster(sequence_length=7)
        df = generate_synthetic_training_data(n_days=30)
        # Quick training with few epochs
        forecaster.train(df, epochs=2, batch_size=8)
        assert forecaster.model is not None


class TestMenuPersonalizer:
    def test_model_creation(self):
        personalizer = MenuPersonalizer()
        assert personalizer.model is not None
        assert personalizer.n_neighbors == 10

    def test_meal_feature_preparation(self):
        personalizer = MenuPersonalizer()
        meals_df = pd.DataFrame({
            'id': ['m1', 'm2', 'm3'],
            'name': ['Meal 1', 'Meal 2', 'Meal 3'],
            'cuisine_type': ['North Indian', 'South Indian', 'Chinese'],
            'price': [180, 120, 150],
            'hygiene_score': [4.8, 4.5, 4.6],
            'nutrition_info': [
                {'calories': 650, 'protein': 22},
                {'calories': 420, 'protein': 10},
                {'calories': 550, 'protein': 12}
            ]
        })
        features = personalizer.prepare_meal_features(meals_df)
        assert features.shape[0] == 3
        assert features.shape[1] > 0

    def test_user_meal_matrix(self):
        personalizer = MenuPersonalizer()
        meals_df = pd.DataFrame({
            'id': ['m1', 'm2', 'm3'],
            'cuisine_type': ['North Indian', 'South Indian', 'Chinese'],
            'price': [180, 120, 150]
        })
        ratings_df = pd.DataFrame({
            'user_id': ['u1', 'u1', 'u2'],
            'meal_id': ['m1', 'm2', 'm1'],
            'rating': [5, 4, 3]
        })
        matrix = personalizer.prepare_user_meal_matrix(ratings_df, meals_df)
        assert matrix.shape[0] == 2  # 2 users
        assert matrix.shape[1] == 3  # 3 meals


class TestIntegration:
    def test_full_training_pipeline(self):
        """Test that both models can train on synthetic data"""
        df = generate_synthetic_training_data(n_days=40)

        forecaster = DemandForecaster(sequence_length=7)
        forecaster.train(df, epochs=2, batch_size=8)

        # Test prediction
        recent = df.tail(10)
        pred = forecaster.predict(recent)
        assert 'predicted_meal_count' in pred
        assert 'confidence_score' in pred
        assert pred['predicted_meal_count'] >= 0
        assert 0 <= pred['confidence_score'] <= 1


if __name__ == "__main__":
    pytest.main([__file__, "-v"])