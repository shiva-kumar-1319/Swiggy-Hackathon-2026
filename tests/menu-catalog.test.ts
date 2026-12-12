import { describe, expect, it } from 'vitest'
import { DEMO_MENU_MEALS } from '@/lib/demoMenu'
import { filterMenuMeals, normalizeDietaryPreference } from '@/lib/menuCatalog'

describe('menu catalog dietary filters', () => {
  it('normalizes supported student dietary preference labels', () => {
    expect(normalizeDietaryPreference('Vegetarian')).toBe('veg')
    expect(normalizeDietaryPreference('non-vegetarian')).toBe('non_veg')
    expect(normalizeDietaryPreference('vegan')).toBe('vegan')
    expect(normalizeDietaryPreference('unknown')).toBeNull()
  })

  it.each([
    ['veg', 'veg'],
    ['non-veg', 'non_veg'],
    ['vegan', 'vegan']
  ])('returns only %s meals', (preference, expected) => {
    const meals = filterMenuMeals(DEMO_MENU_MEALS, preference, '')
    expect(meals.length).toBeGreaterThan(0)
    expect(meals.every((meal) => meal.dietary_pref === expected)).toBe(true)
  })

  it('searches dish, restaurant and location without crossing dietary categories', () => {
    const meals = filterMenuMeals(DEMO_MENU_MEALS, 'vegan', 'Block A')
    expect(meals.length).toBeGreaterThan(0)
    expect(meals.every((meal) => meal.dietary_pref === 'vegan')).toBe(true)
    expect(meals.every((meal) => meal.restaurant_location.includes('Block A'))).toBe(true)
  })

  it('returns no meals when a preference is missing or unsupported', () => {
    expect(filterMenuMeals(DEMO_MENU_MEALS, null, '')).toEqual([])
    expect(filterMenuMeals(DEMO_MENU_MEALS, 'pescatarian', '')).toEqual([])
  })
})
