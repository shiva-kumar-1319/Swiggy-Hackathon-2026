'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { updateProfile } from '@/lib/auth'
import { useUserStore, useIsAuthenticated } from '@/stores/userStore'

// Zod validation schemas for each step
const nameSchema = z.object({
  name: z.string()
    .min(2, 'Name must be at least 2 characters')
    .max(50, 'Name is too long')
    .regex(/^[a-zA-Z\s]+$/, 'Name can only contain letters and spaces')
})

const hostelSchema = z.object({
  hostel_block: z.string()
    .min(1, 'Please select your hostel block')
})

const dietarySchema = z.object({
  dietary_pref: z.enum(['veg', 'non-veg', 'vegan'], {
    errorMap: () => ({ message: 'Please select a dietary preference' })
  })
})

const budgetSchema = z.object({
  budget_range: z.enum(['1500-2000', '2000-2500', '2500-3000'], {
    errorMap: () => ({ message: 'Please select a budget range' })
  })
})

// Combined schema for final submission
const onboardingSchema = z.object({
  name: nameSchema.shape.name,
  hostel_block: hostelSchema.shape.hostel_block,
  dietary_pref: dietarySchema.shape.dietary_pref,
  budget_range: budgetSchema.shape.budget_range
})

type OnboardingFormData = z.infer<typeof onboardingSchema>

// Hostel blocks list (can be fetched from API in production)
const HOSTEL_BLOCKS = [
  'Block A', 'Block B', 'Block C', 'Block D', 'Block E',
  'Block F', 'Block G', 'Block H', 'Block I', 'Block J'
]

// Dietary preference options
const DIETARY_OPTIONS = [
  { value: 'veg', label: 'Vegetarian', description: 'No meat, eggs, or fish', icon: '🥗' },
  { value: 'non-veg', label: 'Non-Vegetarian', description: 'Includes meat, eggs, and fish', icon: '🍗' },
  { value: 'vegan', label: 'Vegan', description: 'No animal products at all', icon: '🌱' }
]

// Budget range options
const BUDGET_OPTIONS = [
  { value: '1500-2000', label: '₹1,500 - ₹2,000/month', description: 'Basic plan - Essential meals' },
  { value: '2000-2500', label: '₹2,000 - ₹2,500/month', description: 'Standard plan - Variety + snacks' },
  { value: '2500-3000', label: '₹2,500 - ₹3,000/month', description: 'Premium plan - All meals + premium items' }
]

const STEPS = [
  { id: 'name', title: 'Your Name', subtitle: 'What should we call you?' },
  { id: 'hostel', title: 'Hostel Block', subtitle: 'Where do you stay?' },
  { id: 'dietary', title: 'Food Preference', subtitle: 'What\'s your dietary style?' },
  { id: 'budget', title: 'Budget Range', subtitle: 'What\'s your monthly budget?' }
]

export default function OnboardingPage() {
  const router = useRouter()
  const isAuthenticated = useIsAuthenticated()
  const { user, setUser, profileComplete } = useUserStore()
  
  // Initialize all hooks first (before any early returns)
  const [currentStep, setCurrentStep] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Initialize form with existing user data
  const form = useForm<OnboardingFormData>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      name: user?.name || '',
      hostel_block: user?.hostel_block || '',
      dietary_pref: user?.dietary_pref as OnboardingFormData['dietary_pref'] || 'veg',
      budget_range: user?.budget_range as OnboardingFormData['budget_range'] || '1500-2000'
    },
    mode: 'onChange'
  })

  // Redirect if not authenticated
  if (!isAuthenticated) {
    router.push('/login')
    return null
  }

  // Redirect if profile already complete
  if (profileComplete) {
    router.push('/dashboard')
    return null
  }

  // Validate current step
  const validateStep = async (stepIndex: number): Promise<boolean> => {
    const stepId = STEPS[stepIndex].id
    
    switch (stepId) {
      case 'name':
        return await form.trigger('name')
      case 'hostel':
        return await form.trigger('hostel_block')
      case 'dietary':
        return await form.trigger('dietary_pref')
      case 'budget':
        return await form.trigger('budget_range')
      default:
        return true
    }
  }

  // Handle next step
  const handleNext = async () => {
    const isValid = await validateStep(currentStep)
    if (!isValid) return
    
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(prev => prev + 1)
    }
  }

  // Handle previous step
  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1)
    }
  }

  // Handle form submission
  const onSubmit = async (data: OnboardingFormData) => {
    setError(null)
    setIsSubmitting(true)

    const result = await updateProfile(user!.id, data)
    
    setIsSubmitting(false)

    if (result.success && result.user) {
      setUser(result.user)
      router.push('/dashboard')
      router.refresh()
    } else {
      setError(result.error || 'Failed to save profile. Please try again.')
    }
  }

  // Render step content
  const renderStep = () => {
    const stepId = STEPS[currentStep].id
    
    switch (stepId) {
      case 'name':
        return (
          <div className="space-y-6">
            <h3 className="text-xl font-semibold text-gray-900">{STEPS[currentStep].title}</h3>
            <p className="text-gray-500">{STEPS[currentStep].subtitle}</p>
            
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                Full Name
              </label>
              <input
                {...form.register('name')}
                id="name"
                type="text"
                placeholder="Enter your full name"
                className="w-full px-4 py-3 border border-gray-300 rounded-button focus:ring-2 focus:ring-primary focus:border-primary transition-colors"
                autoComplete="name"
                disabled={isSubmitting}
                aria-describedby="name-error"
              />
              {form.formState.errors.name && (
                <p id="name-error" className="mt-1 text-sm text-red-600" role="alert">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>
          </div>
        )

      case 'hostel':
        return (
          <div className="space-y-6">
            <h3 className="text-xl font-semibold text-gray-900">{STEPS[currentStep].title}</h3>
            <p className="text-gray-500">{STEPS[currentStep].subtitle}</p>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Select your hostel block
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-60 overflow-y-auto">
                {HOSTEL_BLOCKS.map((block) => (
                  <button
                    key={block}
                    type="button"
                    onClick={() => form.setValue('hostel_block', block, { shouldValidate: true })}
                    className={`p-4 border-2 rounded-button text-center transition-all ${
                      form.watch('hostel_block') === block
                        ? 'border-primary bg-primary-soft text-primary-hover'
                        : 'border-gray-200 text-gray-700 hover:border-primary/40 hover:bg-gray-50'
                    }`}
                  >
                    {block}
                  </button>
                ))}
              </div>
              {form.formState.errors.hostel_block && (
                <p className="text-sm text-red-600" role="alert">
                  {form.formState.errors.hostel_block.message}
                </p>
              )}
            </div>
          </div>
        )

      case 'dietary':
        return (
          <div className="space-y-6">
            <h3 className="text-xl font-semibold text-gray-900">{STEPS[currentStep].title}</h3>
            <p className="text-gray-500">{STEPS[currentStep].subtitle}</p>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Select your dietary preference
              </label>
              <div className="space-y-3">
                {DIETARY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => form.setValue('dietary_pref', option.value as OnboardingFormData['dietary_pref'], { shouldValidate: true })}
                    className={`w-full p-4 border-2 rounded-button flex items-center gap-4 transition-all ${
                      form.watch('dietary_pref') === option.value
                        ? 'border-primary bg-primary-soft'
                        : 'border-gray-200 hover:border-primary/40 hover:bg-gray-50'
                    }`}
                  >
                    <span className="text-3xl">{option.icon}</span>
                    <div>
                      <p className="font-medium text-gray-900">{option.label}</p>
                      <p className="text-sm text-gray-500">{option.description}</p>
                    </div>
                    {form.watch('dietary_pref') === option.value && (
                      <svg className="ml-auto w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
              {form.formState.errors.dietary_pref && (
                <p className="text-sm text-red-600" role="alert">
                  {form.formState.errors.dietary_pref.message}
                </p>
              )}
            </div>
          </div>
        )

      case 'budget':
        return (
          <div className="space-y-6">
            <h3 className="text-xl font-semibold text-gray-900">{STEPS[currentStep].title}</h3>
            <p className="text-gray-500">{STEPS[currentStep].subtitle}</p>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Select your monthly budget range
              </label>
              <div className="space-y-3">
                {BUDGET_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => form.setValue('budget_range', option.value as OnboardingFormData['budget_range'], { shouldValidate: true })}
                    className={`w-full p-4 border-2 rounded-button transition-all text-left ${
                      form.watch('budget_range') === option.value
                        ? 'border-primary bg-primary-soft'
                        : 'border-gray-200 hover:border-primary/40 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-gray-900">{option.label}</p>
                        <p className="text-sm text-gray-500">{option.description}</p>
                      </div>
                      {form.watch('budget_range') === option.value && (
                        <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                  </button>
                ))}
              </div>
              {form.formState.errors.budget_range && (
                <p className="text-sm text-red-600" role="alert">
                  {form.formState.errors.budget_range.message}
                </p>
              )}
            </div>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">MessMate</h1>
          <p className="mt-2 text-gray-600">Complete your profile to get started</p>
        </div>

        {/* Progress Steps */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            {STEPS.map((step, index) => (
              <div key={step.id} className="flex flex-col items-center flex-1 relative">
                {/* Connecting line */}
                {index < STEPS.length - 1 && (
                  <div className="absolute top-5 left-1/2 w-full h-1 z-0" style={{ left: index === 0 ? '50%' : '0' }}>
                    <div className={`h-full ${
                      index < currentStep ? 'bg-green-600' : 'bg-gray-300'
                    }`} style={{ width: index === 0 ? '50%' : '100%' }} />
                  </div>
                )}
                
                {/* Step circle */}
                <div className={`relative z-10 flex items-center justify-center w-10 h-10 rounded-full text-sm font-medium transition-all ${
                  index < currentStep
                    ? 'bg-green-600 text-white'
                    : index === currentStep
                    ? 'bg-primary text-white ring-4 ring-primary-soft'
                    : 'bg-gray-300 text-gray-600'
                }`}>
                  {index < currentStep ? (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    index + 1
                  )}
                </div>
                
                {/* Step label */}
                <span className={`mt-2 text-xs font-medium text-center max-w-[80px] ${
                  index <= currentStep ? 'text-gray-900' : 'text-gray-400'
                }`}>
                  {step.title}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-6 p-3 bg-red-50 border border-red-200 text-red-700 rounded-button text-sm" role="alert">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={form.handleSubmit(onSubmit)} className="bg-white rounded-card shadow-sm border border-gray-200 p-6 sm:p-8">
          {/* Step content */}
          <div className="min-h-[300px]">
            {renderStep()}
          </div>

          {/* Navigation buttons */}
          <div className="mt-8 flex justify-between pt-6 border-t border-gray-200">
            <button
              type="button"
              onClick={handleBack}
              disabled={currentStep === 0 || isSubmitting}
              className="px-6 py-3 text-gray-600 font-medium rounded-button hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Back
            </button>

            {currentStep < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={isSubmitting}
                className="px-6 py-3 bg-primary text-white font-medium rounded-button hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-3 bg-green-600 text-white font-medium rounded-button hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Completing...
                  </span>
                ) : (
                  'Complete Setup'
                )}
              </button>
            )}
          </div>
        </form>

        {/* Footer note */}
        <p className="mt-6 text-center text-sm text-gray-500">
          You can update these preferences later in Settings
        </p>
      </div>
    </div>
  )
}