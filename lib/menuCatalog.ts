import type { DietaryPreference, MenuMeal } from './types/meal'

export function normalizeDietaryPreference(value: string | null): DietaryPreference | null {
  switch (value?.trim().toLowerCase()) {
    case 'veg':
    case 'vegetarian':
      return 'veg'
    case 'non-veg':
    case 'non_veg':
    case 'non-vegetarian':
    case 'nonvegetarian':
      return 'non_veg'
    case 'vegan':
      return 'vegan'
    default:
      return null
  }
}

export function filterMenuMeals(
  meals: MenuMeal[],
  dietaryPreference: string | null,
  search: string
): MenuMeal[] {
  const preference = normalizeDietaryPreference(dietaryPreference)
  if (!preference) return []

  const searchTerm = search.trim().toLocaleLowerCase()
  return meals.filter((meal) => {
    if (meal.dietary_pref !== preference) return false
    if (!searchTerm) return true

    return [
      meal.name,
      meal.restaurant_name,
      meal.restaurant_location,
      meal.cuisine_type
    ].some((value) => value.toLocaleLowerCase().includes(searchTerm))
  })
}
