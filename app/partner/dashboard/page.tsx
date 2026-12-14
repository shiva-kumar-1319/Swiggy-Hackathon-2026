'use client'

import NextLink from 'next/link'

import { useState, useEffect, useCallback } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts'
import { CUISINE_TYPES, TIME_SLOTS, createMealSchema, type CuisineType, type TimeSlot } from '@/lib/validations/meal'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { EmptyState } from '@/components/EmptyState'

// Meal type for display
interface Meal {
  id: string
  restaurant_id: string
  name: string
  price: number
  cuisine_type: CuisineType
  nutrition_info: Record<string, unknown> | null
  available_slots: TimeSlot[]
  max_capacity: number
  hygiene_score: number
  created_at: string
}

// API response types
interface MealsResponse {
  meals: Meal[]
  pagination: {
    total: number
    limit: number
    offset: number
    hasMore: boolean
  }
}

interface ApiError {
  error: string
  details?: Record<string, unknown>
}

// Form schema using Zod
const mealFormSchema = createMealSchema.extend({
  // Override available_slots to handle form array
  available_slots: z.array(z.enum(TIME_SLOTS))
    .min(1, 'At least one time slot is required')
    .refine(
      (slots) => new Set(slots).size === slots.length,
      'Duplicate time slots are not allowed'
    )
})

type MealFormData = z.infer<typeof mealFormSchema>

// Mock demand forecast data
const MOCK_DEMAND_DATA = [
  { day: 'Mon', predicted: 45, actual: 42, capacity: 50 },
  { day: 'Tue', predicted: 52, actual: 48, capacity: 50 },
  { day: 'Wed', predicted: 38, actual: 35, capacity: 50 },
  { day: 'Thu', predicted: 55, actual: 58, capacity: 50 },
  { day: 'Fri', predicted: 62, actual: 60, capacity: 50 },
  { day: 'Sat', predicted: 40, actual: 38, capacity: 50 },
  { day: 'Sun', predicted: 30, actual: 28, capacity: 50 }
]

// Default restaurant ID for demo (in production, get from auth)
const DEFAULT_RESTAURANT_ID = '00000000-0000-0000-0000-000000000001'

export default function PartnerDashboard() {
  const [meals, setMeals] = useState<Meal[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  // React Hook Form setup
  const form = useForm<MealFormData>({
    resolver: zodResolver(mealFormSchema),
    defaultValues: {
      name: '',
      price: 0,
      cuisine_type: 'north-indian',
      nutrition_info: {},
      available_slots: [],
      max_capacity: 50,
      restaurant_id: DEFAULT_RESTAURANT_ID
    },
    mode: 'onChange'
  })

  const selectedSlots = useWatch({ control: form.control, name: 'available_slots' }) as TimeSlot[]

  // Primitive arrays are easier to manage through setValue than useFieldArray
  const appendSlot = (slot: TimeSlot) => {
    form.setValue('available_slots', [...selectedSlots, slot], {
      shouldDirty: true,
      shouldValidate: true
    })
  }

  const removeSlot = (index: number) => {
    form.setValue(
      'available_slots',
      selectedSlots.filter((_, slotIndex) => slotIndex !== index),
      { shouldDirty: true, shouldValidate: true }
    )
  }

  // Pure request helper keeps state updates out of effect bodies
  const requestMeals = useCallback(async (): Promise<MealsResponse> => {
    const response = await fetch(`/api/meals?restaurant_id=${DEFAULT_RESTAURANT_ID}`)
    const data: MealsResponse | ApiError = await response.json()

    if (!response.ok) {
      throw new Error((data as ApiError).error || 'Failed to fetch meals')
    }

    return data as MealsResponse
  }, [])

  // Fetch meals from API for user-triggered refreshes
  const fetchMeals = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const data = await requestMeals()
      setMeals(data.meals)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch meals')
    } finally {
      setIsLoading(false)
    }
  }, [requestMeals])

  // Load meals on mount without a synchronous setState in the effect
  useEffect(() => {
    void requestMeals()
      .then((data) => {
        setMeals(data.meals)
        setError(null)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to fetch meals')
      })
      .finally(() => setIsLoading(false))
  }, [requestMeals])

  // Show toast notification
  const showToast = useCallback((message: string, type: 'success' | 'error') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }, [])

  // Handle form submission
  const onSubmit = async (data: MealFormData) => {
    setIsSubmitting(true)
    setError(null)

    try {
      const url = editingMeal ? `/api/meals/${editingMeal.id}` : '/api/meals'
      const method = editingMeal ? 'PATCH' : 'POST'
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
      
      const result = await response.json()
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to save meal')
      }
      
      showToast(editingMeal ? 'Meal updated successfully' : 'Meal created successfully', 'success')
      setShowForm(false)
      setEditingMeal(null)
      form.reset({
        name: '',
        price: 0,
        cuisine_type: 'north-indian',
        nutrition_info: {},
        available_slots: [],
        max_capacity: 50,
        restaurant_id: DEFAULT_RESTAURANT_ID
      })
      fetchMeals()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save meal')
      showToast(err instanceof Error ? err.message : 'Failed to save meal', 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handle edit meal
  const handleEdit = (meal: Meal) => {
    setEditingMeal(meal)
    form.reset({
      name: meal.name,
      price: meal.price,
      cuisine_type: meal.cuisine_type,
      nutrition_info: meal.nutrition_info || {},
      available_slots: meal.available_slots,
      max_capacity: meal.max_capacity,
      restaurant_id: meal.restaurant_id
    })
    setShowForm(true)
  }

  // Handle delete meal
  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this meal?')) return
    
    setError(null)
    try {
      const response = await fetch(`/api/meals/${id}`, {
        method: 'DELETE'
      })
      
      const result = await response.json()
      
      if (!response.ok) {
        throw new Error(result.error || 'Failed to delete meal')
      }
      
      showToast('Meal deleted successfully', 'success')
      fetchMeals()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete meal')
      showToast(err instanceof Error ? err.message : 'Failed to delete meal', 'error')
    }
  }

  // Handle cancel form
  const handleCancel = () => {
    setShowForm(false)
    setEditingMeal(null)
    form.reset({
      name: '',
      price: 0,
      cuisine_type: 'north-indian',
      nutrition_info: {},
      available_slots: [],
      max_capacity: 50,
      restaurant_id: DEFAULT_RESTAURANT_ID
    })
  }

  // Format price for display
  const formatPrice = (price: number) => `₹${price}`

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-bold text-gray-900">MessMate Partner Dashboard</h1>
              <NextLink className="font-bold text-orange-800" href="/partner/sales">Sales &amp; food waste →</NextLink>
              <span className="px-3 py-1 bg-primary-soft text-primary-hover text-sm font-medium rounded-full">
                Restaurant View
              </span>
            </div>
            <button
              onClick={() => setShowForm(true)}
              className="px-4 py-2 bg-primary text-white font-medium rounded-button hover:bg-primary-hover transition-colors"
            >
              + Add New Meal
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Toast Notification */}
        {toast && (
          <div className="fixed top-4 right-4 z-50 animate-slide-in">
            <div className={`px-4 py-3 rounded-button shadow-lg text-white ${
              toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
            }`}>
              {toast.message}
            </div>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-button" role="alert">
            {error}
          </div>
        )}

        {/* Demand Forecast Chart Section */}
        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Weekly Demand Forecast</h2>
          <div className="bg-white rounded-card shadow-sm border border-gray-200 p-6">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={MOCK_DEMAND_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="day" stroke="#6b7280" fontSize={12} />
                <YAxis stroke="#6b7280" fontSize={12} />
                <Tooltip 
                  formatter={(value) => [`${Number(value ?? 0)} orders`, 'Orders']}
                  labelFormatter={(day) => `Day: ${String(day)}`}
                />
                <Legend />
                <Bar dataKey="predicted" fill="#fc8019" name="Predicted Demand" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" fill="#10b981" name="Actual Orders" radius={[4, 4, 0, 0]} />
                <Bar dataKey="capacity" fill="#f59e0b" name="Max Capacity" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-4 flex gap-6 text-sm text-gray-600">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-primary rounded" />
                <span>Predicted Demand (AI)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-green-600 rounded" />
                <span>Actual Orders</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-amber-600 rounded" />
                <span>Max Capacity</span>
              </div>
            </div>
            <p className="mt-3 text-sm text-gray-500">
              <strong>Note:</strong> This is mock data. Real AI forecasting will use LSTM models on historical orders, weather, and exam calendar.
            </p>
          </div>
        </section>

        {/* Meals List Section */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900">Your Meals</h2>
            <span className="text-sm text-gray-500">{meals.length} meals</span>
          </div>

          {/* Loading State */}
          {isLoading && <LoadingSkeleton variant="table" rows={4} />}

          {/* Empty State */}
          {!isLoading && meals.length === 0 && (
            <EmptyState
              title="No meals yet"
              description="Add your first meal to start receiving student orders."
              action={
                <button
                  onClick={() => setShowForm(true)}
                  className="px-4 py-2 bg-primary text-white font-medium rounded-button hover:bg-primary-hover transition-colors"
                >
                  Add Your First Meal
                </button>
              }
            />
          )}

          {/* Meals Table */}
          {!isLoading && meals.length > 0 && (
            <div className="bg-white rounded-card shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-b border-gray-200">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Meal</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cuisine</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Time Slots</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Capacity</th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Hygiene</th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {meals.map((meal) => (
                      <tr key={meal.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4">
                          <div className="font-medium text-gray-900">{meal.name}</div>
                          <div className="text-sm text-gray-500 truncate max-w-xs">
                            {meal.nutrition_info && Object.keys(meal.nutrition_info as object).length > 0
                              ? `Calories: ${(meal.nutrition_info as Record<string, number>).calories || 'N/A'} | Protein: ${(meal.nutrition_info as Record<string, number>).protein || 'N/A'}g`
                              : 'No nutrition info'
                            }
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="px-2 py-1 text-xs font-medium bg-primary-soft text-primary-hover rounded-full capitalize">
                            {meal.cuisine_type.replace('-', ' ')}
                          </span>
                        </td>
                        <td className="px-6 py-4 font-medium text-gray-900">{formatPrice(meal.price)}</td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1">
                            {meal.available_slots.map((slot) => (
                              <span key={slot} className="px-2 py-0.5 text-xs bg-gray-100 text-gray-700 rounded">
                                {slot}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-gray-900">{meal.max_capacity}</td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1">
                              <span className="text-lg">{meal.hygiene_score >= 4.5 ? '🟢' : meal.hygiene_score >= 4.0 ? '🟡' : '🔴'}</span>
                              <span className="font-medium">{meal.hygiene_score.toFixed(1)}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleEdit(meal)}
                              className="px-3 py-1.5 text-sm font-medium text-primary hover:text-primary-hover hover:bg-primary-soft rounded-button transition-colors"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(meal.id)}
                              className="px-3 py-1.5 text-sm font-medium text-red-600 hover:text-red-700 hover:bg-red-50 rounded-button transition-colors"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Add/Edit Meal Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50 transition-opacity" onClick={handleCancel} />
            
            <div className="relative bg-white rounded-card shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
              {/* Modal Header */}
              <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white z-10">
                <h3 className="text-lg font-semibold text-gray-900">
                  {editingMeal ? 'Edit Meal' : 'Add New Meal'}
                </h3>
                <button
                  onClick={handleCancel}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-6">
                {/* Meal Name */}
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                    Meal Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    {...form.register('name')}
                    id="name"
                    type="text"
                    placeholder="e.g., Butter Chicken with Naan"
                    className="w-full px-4 py-3 border border-gray-300 rounded-button focus:ring-2 focus:ring-primary focus:border-primary transition-colors"
                    disabled={isSubmitting}
                  />
                  {form.formState.errors.name && (
                    <p className="mt-1 text-sm text-red-600" role="alert">
                      {form.formState.errors.name.message}
                    </p>
                  )}
                </div>

                {/* Price */}
                <div>
                  <label htmlFor="price" className="block text-sm font-medium text-gray-700 mb-1">
                    Price (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    {...form.register('price', { valueAsNumber: true })}
                    id="price"
                    type="number"
                    min="1"
                    placeholder="e.g., 180"
                    className="w-full px-4 py-3 border border-gray-300 rounded-button focus:ring-2 focus:ring-primary focus:border-primary transition-colors"
                    disabled={isSubmitting}
                  />
                  {form.formState.errors.price && (
                    <p className="mt-1 text-sm text-red-600" role="alert">
                      {form.formState.errors.price.message}
                    </p>
                  )}
                </div>

                {/* Cuisine Type */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Cuisine Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    {...form.register('cuisine_type')}
                    className="w-full px-4 py-3 border border-gray-300 rounded-button focus:ring-2 focus:ring-primary focus:border-primary transition-colors"
                    disabled={isSubmitting}
                  >
                    {CUISINE_TYPES.map((cuisine) => (
                      <option key={cuisine} value={cuisine}>
                        {cuisine.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                      </option>
                    ))}
                  </select>
                  {form.formState.errors.cuisine_type && (
                    <p className="mt-1 text-sm text-red-600" role="alert">
                      {form.formState.errors.cuisine_type.message}
                    </p>
                  )}
                </div>

                {/* Nutrition Info */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Nutrition Info (Optional)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {([
                      { key: 'calories', label: 'Calories', unit: 'kcal' },
                      { key: 'protein', label: 'Protein', unit: 'g' },
                      { key: 'carbs', label: 'Carbs', unit: 'g' },
                      { key: 'fat', label: 'Fat', unit: 'g' },
                      { key: 'fiber', label: 'Fiber', unit: 'g' },
                      { key: 'sugar', label: 'Sugar', unit: 'g' }
                    ] as const).map(({ key, label, unit }) => (
                      <div key={key}>
                        <label className="block text-xs text-gray-500 mb-1">{label} ({unit})</label>
                        <input
                          {...form.register(`nutrition_info.${key}`, { valueAsNumber: true })}
                          type="number"
                          min="0"
                          step="0.1"
                          placeholder="0"
                          className="w-full px-3 py-2 border border-gray-300 rounded-button focus:ring-2 focus:ring-primary focus:border-primary text-sm"
                          disabled={isSubmitting}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Available Time Slots */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-medium text-gray-700">
                      Available Time Slots <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => appendSlot(TIME_SLOTS[0])}
                       disabled={selectedSlots.length >= TIME_SLOTS.length || isSubmitting}
                      className="px-3 py-1 text-sm font-medium text-primary hover:text-primary-hover hover:bg-primary-soft rounded-button transition-colors disabled:opacity-50"
                    >
                      + Add Slot
                    </button>
                  </div>
                  
                  <div className="space-y-2">
                    {selectedSlots.map((slot, index) => (
                      <div key={`${slot}-${index}`} className="flex items-center gap-2">
                        <select
                          {...form.register(`available_slots.${index}`)}
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-button focus:ring-2 focus:ring-primary focus:border-primary"
                          disabled={isSubmitting}
                        >
                          <option value="">Select time slot</option>
                          {TIME_SLOTS.filter(candidate =>
                            !selectedSlots.some((value, slotIndex) => slotIndex !== index && value === candidate)
                          ).map((candidate) => (
                            <option key={candidate} value={candidate}>{candidate}</option>
                          ))}
                        </select>
                        {selectedSlots.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeSlot(index)}
                            className="px-3 py-2 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-button transition-colors"
                            disabled={isSubmitting}
                          >
                            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  
                  {form.formState.errors.available_slots && (
                    <p className="mt-1 text-sm text-red-600" role="alert">
                      {form.formState.errors.available_slots.message}
                    </p>
                  )}

                  {selectedSlots.length === 0 && (
                    <p className="mt-2 text-sm text-gray-500">Click &apos;Add Slot&apos; to add available delivery times</p>
                  )}
                </div>

                {/* Max Capacity */}
                <div>
                  <label htmlFor="max_capacity" className="block text-sm font-medium text-gray-700 mb-1">
                    Max Capacity per Slot <span className="text-red-500">*</span>
                  </label>
                  <input
                    {...form.register('max_capacity', { valueAsNumber: true })}
                    id="max_capacity"
                    type="number"
                    min="1"
                    placeholder="e.g., 50"
                    className="w-full px-4 py-3 border border-gray-300 rounded-button focus:ring-2 focus:ring-primary focus:border-primary transition-colors"
                    disabled={isSubmitting}
                  />
                  {form.formState.errors.max_capacity && (
                    <p className="mt-1 text-sm text-red-600" role="alert">
                      {form.formState.errors.max_capacity.message}
                    </p>
                  )}
                </div>

                {/* Form Actions */}
                <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="px-4 py-2 text-gray-600 font-medium rounded-button hover:bg-gray-100 transition-colors"
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-primary text-white font-medium rounded-button hover:bg-primary-hover transition-colors disabled:opacity-50"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <span className="flex items-center gap-2">
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Saving...
                      </span>
                    ) : (
                      editingMeal ? 'Update Meal' : 'Create Meal'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes slide-in {
          from {
            opacity: 0;
            transform: translateX(100%);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        .animate-slide-in {
          animation: slide-in 0.3s ease-out;
        }
      `}</style>
    </div>
  )
}
