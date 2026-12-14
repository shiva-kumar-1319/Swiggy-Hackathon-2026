import { CAMPUS_NAME, UNSPLASH_MEALS } from './constants'
import type { DietaryPreference, MenuMeal } from './types/meal'

interface DemoMealSeed {
  slug: string
  name: string
  dietary_pref: DietaryPreference
  price: number
  cuisine_type: string
  calories: number
  protein: number
  hygiene_score: number
  average_rating: number
  rating_count: number
  delivery_eta_minutes: number
  restaurant_name: string
  restaurant_location: string
  image_url: string
}

// Pilot prices and nutrition are sample estimates, never Swiggy menu overrides.
const demoMealSeeds: DemoMealSeed[] = [
  { slug:'mini-thali', name:'Mini South Indian Thali', dietary_pref:'veg', price:69, cuisine_type:'South Indian', calories:460, protein:13, hygiene_score:4.6, average_rating:4.5, rating_count:0, delivery_eta_minutes:20, restaurant_name:'Spice Route', restaurant_location:CAMPUS_NAME, image_url:UNSPLASH_MEALS.thali },
  { slug:'dal-rice', name:'Dal Rice Combo', dietary_pref:'veg', price:79, cuisine_type:'North Indian', calories:410, protein:15, hygiene_score:4.8, average_rating:4.6, rating_count:0, delivery_eta_minutes:20, restaurant_name:'Green Leaf Kitchen', restaurant_location:CAMPUS_NAME, image_url:UNSPLASH_MEALS.khichdi },
  { slug:'veg-meals', name:'Vegetable Rice & Chana', dietary_pref:'vegan', price:89, cuisine_type:'Indian', calories:480, protein:16, hygiene_score:4.8, average_rating:4.5, rating_count:0, delivery_eta_minutes:20, restaurant_name:'Green Leaf Kitchen', restaurant_location:CAMPUS_NAME, image_url:UNSPLASH_MEALS.chickpea },
  { slug:'egg-combo', name:'Egg Curry Mini Meal', dietary_pref:'non_veg', price:99, cuisine_type:'Indian', calories:470, protein:20, hygiene_score:4.6, average_rating:4.5, rating_count:0, delivery_eta_minutes:20, restaurant_name:'Spice Route', restaurant_location:CAMPUS_NAME, image_url:UNSPLASH_MEALS.thali },
  { slug:'chicken-bowl', name:'Chicken Rice Bowl', dietary_pref:'non_veg', price:119, cuisine_type:'Indian', calories:510, protein:28, hygiene_score:4.7, average_rating:4.6, rating_count:0, delivery_eta_minutes:20, restaurant_name:'Healthy Bowl Co.', restaurant_location:CAMPUS_NAME, image_url:UNSPLASH_MEALS.biryani },
  { slug: 'paneer-rice', name: 'Paneer Butter Masala with Jeera Rice', dietary_pref: 'veg', price: 180, cuisine_type: 'North Indian', calories: 650, protein: 22, hygiene_score: 4.8, average_rating: 4.7, rating_count: 186, delivery_eta_minutes: 25, restaurant_name: 'Green Leaf Kitchen', restaurant_location: `Block A, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.paneer },
  { slug: 'dal-naan', name: 'Dal Makhani with Butter Naan', dietary_pref: 'veg', price: 150, cuisine_type: 'North Indian', calories: 580, protein: 18, hygiene_score: 4.8, average_rating: 4.6, rating_count: 142, delivery_eta_minutes: 28, restaurant_name: 'Green Leaf Kitchen', restaurant_location: `Block A, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.thali },
  { slug: 'veg-biryani', name: 'Veg Biryani with Raita', dietary_pref: 'veg', price: 160, cuisine_type: 'North Indian', calories: 520, protein: 12, hygiene_score: 4.7, average_rating: 4.5, rating_count: 97, delivery_eta_minutes: 30, restaurant_name: 'Green Leaf Kitchen', restaurant_location: `Block A, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.biryani },
  { slug: 'chole-bhature', name: 'Chole Bhature', dietary_pref: 'veg', price: 140, cuisine_type: 'North Indian', calories: 620, protein: 15, hygiene_score: 4.6, average_rating: 4.4, rating_count: 113, delivery_eta_minutes: 24, restaurant_name: 'Green Leaf Kitchen', restaurant_location: `Block A, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.chickpea },
  { slug: 'masala-dosa', name: 'Masala Dosa with Sambar & Chutney', dietary_pref: 'veg', price: 120, cuisine_type: 'South Indian', calories: 420, protein: 10, hygiene_score: 4.5, average_rating: 4.6, rating_count: 205, delivery_eta_minutes: 22, restaurant_name: 'Spice Route', restaurant_location: `Block B, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.dosa },
  { slug: 'veg-fried-rice', name: 'Veg Fried Rice with Manchurian', dietary_pref: 'veg', price: 150, cuisine_type: 'Chinese', calories: 550, protein: 12, hygiene_score: 4.4, average_rating: 4.3, rating_count: 81, delivery_eta_minutes: 27, restaurant_name: 'Spice Route', restaurant_location: `Block B, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.friedRice },
  { slug: 'idli-vada', name: 'Idli Vada Combo', dietary_pref: 'veg', price: 100, cuisine_type: 'South Indian', calories: 320, protein: 8, hygiene_score: 4.6, average_rating: 4.5, rating_count: 132, delivery_eta_minutes: 20, restaurant_name: 'Spice Route', restaurant_location: `Block B, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.idli },
  { slug: 'hakka-noodles', name: 'Hakka Noodles with Veg Manchurian', dietary_pref: 'veg', price: 140, cuisine_type: 'Chinese', calories: 480, protein: 11, hygiene_score: 4.3, average_rating: 4.2, rating_count: 74, delivery_eta_minutes: 29, restaurant_name: 'Spice Route', restaurant_location: `Block B, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.noodles },
  { slug: 'quinoa-buddha-bowl', name: 'Quinoa Buddha Bowl', dietary_pref: 'vegan', price: 220, cuisine_type: 'Healthy', calories: 450, protein: 18, hygiene_score: 4.9, average_rating: 4.8, rating_count: 154, delivery_eta_minutes: 26, restaurant_name: 'Healthy Bowl Co.', restaurant_location: `Block C, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.buddhaBowl },
  { slug: 'chickpea-spinach', name: 'Chickpea & Spinach Curry with Brown Rice', dietary_pref: 'vegan', price: 170, cuisine_type: 'North Indian', calories: 490, protein: 20, hygiene_score: 4.8, average_rating: 4.6, rating_count: 93, delivery_eta_minutes: 28, restaurant_name: 'Green Leaf Kitchen', restaurant_location: `Block A, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.chickpea },
  { slug: 'tofu-stir-fry', name: 'Tofu Stir-Fry Protein Bowl', dietary_pref: 'vegan', price: 210, cuisine_type: 'Healthy', calories: 510, protein: 26, hygiene_score: 4.9, average_rating: 4.7, rating_count: 118, delivery_eta_minutes: 24, restaurant_name: 'Healthy Bowl Co.', restaurant_location: `Block C, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.quinoa },
  { slug: 'lentil-khichdi', name: 'Vegan Lentil Khichdi', dietary_pref: 'vegan', price: 160, cuisine_type: 'Healthy', calories: 430, protein: 17, hygiene_score: 4.8, average_rating: 4.5, rating_count: 67, delivery_eta_minutes: 23, restaurant_name: 'Healthy Bowl Co.', restaurant_location: `Block C, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.khichdi },
  { slug: 'avocado-chickpea', name: 'Avocado Chickpea Salad', dietary_pref: 'vegan', price: 230, cuisine_type: 'Healthy', calories: 390, protein: 16, hygiene_score: 4.9, average_rating: 4.7, rating_count: 89, delivery_eta_minutes: 25, restaurant_name: 'Healthy Bowl Co.', restaurant_location: `Block C, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.avocado },
  { slug: 'vegan-masala-dosa', name: 'Vegan Masala Dosa with Coconut Chutney', dietary_pref: 'vegan', price: 150, cuisine_type: 'South Indian', calories: 400, protein: 9, hygiene_score: 4.7, average_rating: 4.4, rating_count: 58, delivery_eta_minutes: 22, restaurant_name: 'Spice Route', restaurant_location: `Block B, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.dosa },
  { slug: 'chicken-salad', name: 'Grilled Chicken Salad Bowl', dietary_pref: 'non_veg', price: 250, cuisine_type: 'Healthy', calories: 380, protein: 35, hygiene_score: 4.9, average_rating: 4.8, rating_count: 176, delivery_eta_minutes: 26, restaurant_name: 'Healthy Bowl Co.', restaurant_location: `Block C, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.grilledChicken },
  { slug: 'butter-chicken', name: 'Butter Chicken with Jeera Rice', dietary_pref: 'non_veg', price: 240, cuisine_type: 'North Indian', calories: 720, protein: 36, hygiene_score: 4.8, average_rating: 4.7, rating_count: 221, delivery_eta_minutes: 30, restaurant_name: 'Green Leaf Kitchen', restaurant_location: `Block A, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.butterChicken },
  { slug: 'chicken-biryani', name: 'Chicken Dum Biryani', dietary_pref: 'non_veg', price: 240, cuisine_type: 'North Indian', calories: 680, protein: 32, hygiene_score: 4.7, average_rating: 4.6, rating_count: 198, delivery_eta_minutes: 32, restaurant_name: 'Spice Route', restaurant_location: `Block B, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.biryani },
  { slug: 'egg-curry', name: 'Egg Curry with Steamed Rice', dietary_pref: 'non_veg', price: 180, cuisine_type: 'North Indian', calories: 560, protein: 24, hygiene_score: 4.6, average_rating: 4.4, rating_count: 106, delivery_eta_minutes: 27, restaurant_name: 'Green Leaf Kitchen', restaurant_location: `Block A, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.thali },
  { slug: 'chicken-tikka-wrap', name: 'Chicken Tikka Wrap', dietary_pref: 'non_veg', price: 220, cuisine_type: 'North Indian', calories: 510, protein: 33, hygiene_score: 4.8, average_rating: 4.6, rating_count: 127, delivery_eta_minutes: 24, restaurant_name: 'Spice Route', restaurant_location: `Block B, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.wrap },
  { slug: 'fish-curry', name: 'Fish Curry with Steamed Rice', dietary_pref: 'non_veg', price: 260, cuisine_type: 'South Indian', calories: 590, protein: 31, hygiene_score: 4.8, average_rating: 4.5, rating_count: 72, delivery_eta_minutes: 34, restaurant_name: 'Healthy Bowl Co.', restaurant_location: `Block C, Campus Food Court, ${CAMPUS_NAME}`, image_url: UNSPLASH_MEALS.fishCurry }
]

export const DEMO_MENU_MEALS: MenuMeal[] = demoMealSeeds.map((seed) => ({
  id: `demo-${seed.slug}`,
  restaurant_id: `demo-${seed.restaurant_name.toLowerCase().replace(/ /g, '-')}`,
  name: seed.name,
  price: seed.price,
  cuisine_type: seed.cuisine_type,
  nutrition_info: { calories: seed.calories, protein: seed.protein },
  available_slots: ['11:30', '13:00', '19:00'],
  max_capacity: 40,
  hygiene_score: seed.hygiene_score,
  dietary_pref: seed.dietary_pref,
  created_at: '2026-12-12T00:00:00.000Z',
  image_url: seed.image_url,
  average_rating: seed.average_rating,
  rating_count: seed.rating_count,
  delivery_eta_minutes: seed.delivery_eta_minutes,
  restaurant_name: seed.restaurant_name,
  restaurant_location: seed.restaurant_location,
  match_score: seed.average_rating / 5,
  match_reasons: ['Fits your dietary preference', 'Available for batch delivery']
}))
