import numpy as np
import pandas as pd
from sklearn.neighbors import NearestNeighbors
from sklearn.preprocessing import StandardScaler
import tensorflow as tf
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout
from tensorflow.keras.optimizers import Adam
import joblib
import os

MODEL_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODEL_DIR, exist_ok=True)


class DemandForecaster:
    """LSTM model for demand forecasting per hostel_block per time_slot"""

    def __init__(self, sequence_length: int = 14, n_features: int = 6):
        self.sequence_length = sequence_length
        self.n_features = n_features
        self.model = self._build_model()
        self.scaler = StandardScaler()

    def _build_model(self) -> Sequential:
        model = Sequential([
            LSTM(64, return_sequences=True, input_shape=(self.sequence_length, self.n_features)),
            Dropout(0.2),
            LSTM(32, return_sequences=False),
            Dropout(0.2),
            Dense(16, activation='relu'),
            Dense(1)  # Predicted meal count
        ])
        model.compile(optimizer=Adam(learning_rate=0.001), loss='mse', metrics=['mae'])
        return model

    def prepare_features(self, df: pd.DataFrame) -> np.ndarray:
        """
        Features: [historical_orders, temperature, is_exam_day, day_of_week, is_weekend, holiday_flag]
        """
        features = df[['orders', 'temperature', 'is_exam_day', 'day_of_week', 'is_weekend', 'holiday_flag']].values
        return self.scaler.fit_transform(features)

    def create_sequences(self, data: np.ndarray) -> tuple:
        X, y = [], []
        for i in range(self.sequence_length, len(data)):
            X.append(data[i-self.sequence_length:i])
            y.append(data[i, 0])  # Predict orders (first column)
        return np.array(X), np.array(y)

    def train(self, df: pd.DataFrame, epochs: int = 50, batch_size: int = 16):
        features = self.prepare_features(df)
        X, y = self.create_sequences(features)
        split = int(0.8 * len(X))
        X_train, X_val = X[:split], X[split:]
        y_train, y_val = y[:split], y[split:]

        self.model.fit(
            X_train, y_train,
            validation_data=(X_val, y_val),
            epochs=epochs,
            batch_size=batch_size,
            verbose=1
        )
        self.save()

    def predict(self, recent_data: pd.DataFrame) -> dict:
        features = self.scaler.transform(
            recent_data[['orders', 'temperature', 'is_exam_day', 'day_of_week', 'is_weekend', 'holiday_flag']].values
        )
        if len(features) < self.sequence_length:
            raise ValueError(f"Need at least {self.sequence_length} days of data")

        sequence = features[-self.sequence_length:].reshape(1, self.sequence_length, self.n_features)
        pred = self.model.predict(sequence, verbose=0)[0][0]
        confidence = min(0.95, max(0.5, 1.0 - abs(pred - recent_data['orders'].mean()) / recent_data['orders'].mean()))

        return {
            "predicted_meal_count": max(0, int(round(pred))),
            "confidence_score": round(confidence, 2)
        }

    def save(self):
        self.model.save(os.path.join(MODEL_DIR, "demand_forecaster.keras"))
        joblib.dump(self.scaler, os.path.join(MODEL_DIR, "demand_scaler.pkl"))

    @classmethod
    def load(cls):
        forecaster = cls()
        forecaster.model = tf.keras.models.load_model(os.path.join(MODEL_DIR, "demand_forecaster.keras"))
        forecaster.scaler = joblib.load(os.path.join(MODEL_DIR, "demand_scaler.pkl"))
        return forecaster


class MenuPersonalizer:
    """Collaborative filtering for menu recommendations"""

    def __init__(self, n_neighbors: int = 10):
        self.n_neighbors = n_neighbors
        self.model = NearestNeighbors(n_neighbors=n_neighbors, metric='cosine')
        self.meal_features = None
        self.user_meal_matrix = None

    def prepare_meal_features(self, meals_df: pd.DataFrame) -> np.ndarray:
        """Create meal feature vectors from cuisine, price, nutrition, dietary tags"""
        # One-hot encode cuisine_type
        cuisine_dummies = pd.get_dummies(meals_df['cuisine_type'], prefix='cuisine')

        # Normalize price
        price_norm = (meals_df['price'] - meals_df['price'].mean()) / meals_df['price'].std()

        # Nutrition features (if available)
        nutrition_features = pd.DataFrame()
        if 'nutrition_info' in meals_df.columns:
            nutrition_features = pd.json_normalize(meals_df['nutrition_info']).fillna(0)
            nutrition_features = (nutrition_features - nutrition_features.mean()) / nutrition_features.std()

        # Combine
        features = pd.concat([cuisine_dummies, price_norm.rename('price_norm'), nutrition_features], axis=1)
        self.meal_features = features.fillna(0).values
        return self.meal_features

    def prepare_user_meal_matrix(self, ratings_df: pd.DataFrame, meals_df: pd.DataFrame) -> np.ndarray:
        """Create user-meal rating matrix"""
        matrix = ratings_df.pivot_table(index='user_id', columns='meal_id', values='rating', fill_value=0)
        # Align with meals_df
        matrix = matrix.reindex(columns=meals_df['id'], fill_value=0)
        self.user_meal_matrix = matrix.values
        return self.user_meal_matrix

    def train(self, meals_df: pd.DataFrame, ratings_df: pd.DataFrame):
        self.prepare_meal_features(meals_df)
        self.prepare_user_meal_matrix(ratings_df, meals_df)
        # Fit on meal features for content-based, or user_meal_matrix for collaborative
        self.model.fit(self.meal_features)
        self.save()

    def recommend(self, user_id: str, meals_df: pd.DataFrame, user_ratings: pd.DataFrame, top_k: int = 5) -> list:
        """Get top-k meal recommendations for a user"""
        if self.meal_features is None:
            raise ValueError("Model not trained")

        # Find similar meals to user's highly rated meals
        user_rated = user_ratings[user_ratings['user_id'] == user_id]
        if user_rated.empty:
            # Cold start: recommend popular/high-rated meals
            return meals_df.nlargest(top_k, 'hygiene_score')[['id', 'name', 'hygiene_score']].to_dict('records')

        liked_meals = user_rated[user_rated['rating'] >= 4]['meal_id'].tolist()
        if not liked_meals:
            liked_meals = user_rated.nlargest(3, 'rating')['meal_id'].tolist()

        # Get indices of liked meals
        meal_id_to_idx = {mid: i for i, mid in enumerate(meals_df['id'])}
        liked_indices = [meal_id_to_idx[m] for m in liked_meals if m in meal_id_to_idx]

        if not liked_indices:
            return meals_df.nlargest(top_k, 'hygiene_score')[['id', 'name', 'hygiene_score']].to_dict('records')

        # Average feature vector of liked meals
        user_profile = self.meal_features[liked_indices].mean(axis=0).reshape(1, -1)

        # Find nearest neighbors
        distances, indices = self.model.kneighbors(user_profile, n_neighbors=top_k + len(liked_indices))

        # Filter out already liked meals
        recommendations = []
        for idx in indices[0]:
            meal_id = meals_df.iloc[idx]['id']
            if meal_id not in liked_meals:
                recommendations.append({
                    "meal_id": meal_id,
                    "name": meals_df.iloc[idx]['name'],
                    "score": float(1 - distances[0][list(indices[0]).index(idx)])
                })
            if len(recommendations) >= top_k:
                break

        return recommendations

    def save(self):
        joblib.dump(self.model, os.path.join(MODEL_DIR, "menu_personalizer.pkl"))
        joblib.dump(self.meal_features, os.path.join(MODEL_DIR, "meal_features.pkl"))

    @classmethod
    def load(cls):
        personalizer = cls()
        personalizer.model = joblib.load(os.path.join(MODEL_DIR, "menu_personalizer.pkl"))
        personalizer.meal_features = joblib.load(os.path.join(MODEL_DIR, "meal_features.pkl"))
        return personalizer


def generate_synthetic_training_data(n_days: int = 180) -> pd.DataFrame:
    """Generate synthetic historical data for demo training"""
    np.random.seed(42)
    dates = pd.date_range(end=pd.Timestamp.now(), periods=n_days, freq='D')

    data = []
    for hostel in ['Block A', 'Block B', 'Block C']:
        base_demand = {'Block A': 45, 'Block B': 38, 'Block C': 32}[hostel]
        for date in dates:
            day_of_week = date.dayofweek
            is_weekend = 1 if day_of_week >= 5 else 0
            is_exam = 1 if (date.month in [4, 5, 11, 12] and np.random.random() < 0.3) else 0
            temperature = np.random.normal(28, 5)
            holiday = 1 if date.dayofyear in [1, 15, 26, 147] else 0  # Sample holidays

            # Demand pattern
            demand = base_demand
            demand += -5 * is_weekend  # Less on weekends
            demand += 8 * is_exam      # More during exams
            demand += np.random.normal(0, 3)  # Noise
            demand = max(10, int(demand))

            data.append({
                'date': date,
                'hostel_block': hostel,
                'orders': demand,
                'temperature': temperature,
                'is_exam_day': is_exam,
                'day_of_week': day_of_week,
                'is_weekend': is_weekend,
                'holiday_flag': holiday
            })

    return pd.DataFrame(data)


if __name__ == "__main__":
    print("Generating synthetic training data...")
    df = generate_synthetic_training_data()

    print("Training Demand Forecaster...")
    forecaster = DemandForecaster()
    forecaster.train(df)

    print("Training Menu Personalizer...")
    # Would need meals and ratings data
    print("Models saved to", MODEL_DIR)