'use client'

import { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

export interface MealRatingProps {
  mealId: string
  mealName: string
  userId: string
  hygieneScore: number
  onRated?: () => void
}

// Star control plus feedback form shown after a meal is picked up or delivered
export function MealRating({
  mealId,
  mealName,
  userId,
  hygieneScore,
  onRated,
}: MealRatingProps) {
  const [rating, setRating] = useState(0)
  const [hovered, setHovered] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedScore, setSubmittedScore] = useState<number | null>(null)

  const submitRating = async () => {
    if (rating === 0) {
      toast.error('Choose a star rating first')
      return
    }

    setIsSubmitting(true)
    try {
      const response = await fetch('/api/ratings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meal_id: mealId, user_id: userId, rating, feedback })
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Could not save rating')
      }

      setSubmittedScore(data.hygiene_score ?? hygieneScore)
      toast.success('Thanks for rating your meal')
      onRated?.()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save rating')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (submittedScore !== null) {
    return (
      <div className="rounded-card border border-green-200 bg-green-50 p-5 text-center">
        <p className="font-semibold text-green-800">Rating saved for {mealName}</p>
        <p className="mt-1 text-sm text-green-700">
          Kitchen hygiene score: {submittedScore.toFixed(1)} / 5
        </p>
      </div>
    )
  }

  return (
    <section className="space-y-4 rounded-card border border-gray-100 bg-white p-5 shadow-card">
      <div>
        <h2 className="text-lg font-semibold text-ink">Rate your meal</h2>
        <p className="text-sm text-ink-muted">
          {mealName} · hygiene {hygieneScore.toFixed(1)} / 5
        </p>
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Meal rating">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            aria-label={`${star} star${star === 1 ? '' : 's'}`}
            aria-pressed={rating === star}
            data-testid={`rating-star-${star}`}
            onMouseEnter={() => setHovered(star)}
            onMouseLeave={() => setHovered(0)}
            onClick={() => setRating(star)}
            className={cn(
              'text-3xl leading-none transition-transform hover:scale-110',
              (hovered || rating) >= star ? 'text-primary' : 'text-gray-300'
            )}
          >
            ★
          </button>
        ))}
      </div>

      <textarea
        aria-label="Meal feedback"
        value={feedback}
        onChange={(event) => setFeedback(event.target.value)}
        rows={2}
        placeholder="What did you think of the meal?"
        className="w-full rounded-button border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/30"
      />

      <Button onClick={() => void submitRating()} isLoading={isSubmitting} fullWidth>
        Submit rating
      </Button>
    </section>
  )
}
