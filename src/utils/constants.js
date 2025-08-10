/**
 * Application constants and enums
 */

// Agent Types
const AGENT_TYPES = {
  PLANNER: 'planner',
  EXECUTOR: 'executor'
};

// Agent States
const AGENT_STATES = {
  IDLE: 'idle',
  PLANNING: 'planning',
  EXECUTING: 'executing',
  WAITING: 'waiting',
  COMPLETED: 'completed',
  ERROR: 'error'
};

// Task Types
const TASK_TYPES = {
  RESEARCH_BEACHES: 'research_beaches',
  CHECK_WEATHER: 'check_weather',
  SEARCH_ACCOMMODATION: 'search_accommodation',
  RECOMMEND_ACTIVITIES: 'recommend_activities',
  GENERATE_ITINERARY: 'generate_itinerary',
  CALCULATE_BUDGET: 'calculate_budget'
};

// Task Status
const TASK_STATUS = {
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  FAILED: 'failed',
  SKIPPED: 'skipped'
};

// Blue Flag Beaches in India
const INDIAN_BLUE_FLAG_BEACHES = [
  {
    name: 'Shivrajpur Beach',
    state: 'Gujarat',
    location: 'Dwarka',
    coordinates: { lat: 22.2394, lng: 68.9678 },
    features: ['Clean water', 'Safety measures', 'Environmental management'],
    activities: ['Swimming', 'Water sports', 'Beach volleyball']
  },
  {
    name: 'Ghoghla Beach',
    state: 'Daman and Diu',
    location: 'Diu',
    coordinates: { lat: 20.7144, lng: 70.9876 },
    features: ['Pristine sand', 'Blue flag certified', 'Tourist facilities'],
    activities: ['Swimming', 'Parasailing', 'Jet skiing']
  },
  {
    name: 'Kasarkod Beach',
    state: 'Karnataka',
    location: 'Karwar',
    coordinates: { lat: 14.8167, lng: 74.1167 },
    features: ['Eco-friendly', 'Clean facilities', 'Safety standards'],
    activities: ['Swimming', 'Surfing', 'Beach camping']
  },
  {
    name: 'Padubidri Beach',
    state: 'Karnataka',
    location: 'Udupi',
    coordinates: { lat: 13.1333, lng: 74.7667 },
    features: ['Environmental quality', 'Safety services', 'Accessibility'],
    activities: ['Swimming', 'Beach walks', 'Photography']
  },
  {
    name: 'Kappad Beach',
    state: 'Kerala',
    location: 'Kozhikode',
    coordinates: { lat: 11.3833, lng: 75.7167 },
    features: ['Historical significance', 'Clean environment', 'Tourist amenities'],
    activities: ['Swimming', 'Historical tours', 'Sunset viewing']
  },
  {
    name: 'Eden Beach',
    state: 'Puducherry',
    location: 'Puducherry',
    coordinates: { lat: 11.9139, lng: 79.8145 },
    features: ['Urban beach', 'Clean water', 'Modern facilities'],
    activities: ['Swimming', 'Beach sports', 'Cafes and restaurants']
  },
  {
    name: 'Golden Beach',
    state: 'Odisha',
    location: 'Puri',
    coordinates: { lat: 19.8135, lng: 85.8312 },
    features: ['Golden sand', 'Religious significance', 'Clean environment'],
    activities: ['Swimming', 'Temple visits', 'Cultural experiences']
  },
  {
    name: 'Radhanagar Beach',
    state: 'Andaman and Nicobar Islands',
    location: 'Havelock Island',
    coordinates: { lat: 12.0167, lng: 92.9667 },
    features: ['Crystal clear water', 'White sand', 'Pristine environment'],
    activities: ['Swimming', 'Snorkeling', 'Scuba diving']
  }
];

// Travel Preferences
const TRAVEL_PREFERENCES = {
  BUDGET: {
    BUDGET: 'budget',
    MODERATE: 'moderate',
    LUXURY: 'luxury'
  },
  ACCOMMODATION: {
    HOTEL: 'hotel',
    RESORT: 'resort',
    GUESTHOUSE: 'guesthouse',
    HOMESTAY: 'homestay',
    CAMPING: 'camping'
  },
  ACTIVITIES: {
    SWIMMING: 'swimming',
    WATER_SPORTS: 'water_sports',
    SIGHTSEEING: 'sightseeing',
    CULTURAL: 'cultural',
    ADVENTURE: 'adventure',
    RELAXATION: 'relaxation',
    PHOTOGRAPHY: 'photography',
    FOOD_TOURISM: 'food_tourism'
  }
};

// API Response Codes
const API_RESPONSE_CODES = {
  SUCCESS: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503
};

// Error Types
const ERROR_TYPES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  AGENT_ERROR: 'AGENT_ERROR',
  TOOL_ERROR: 'TOOL_ERROR',
  EXTERNAL_API_ERROR: 'EXTERNAL_API_ERROR',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',
  COST_LIMIT_ERROR: 'COST_LIMIT_ERROR'
};

// Tool Names
const TOOL_NAMES = {
  BEACH_RESEARCH: 'beach_research',
  WEATHER_CHECK: 'weather_check',
  ACCOMMODATION_SEARCH: 'accommodation_search',
  ACTIVITY_RECOMMENDATION: 'activity_recommendation',
  ITINERARY_GENERATION: 'itinerary_generation',
  BUDGET_CALCULATION: 'budget_calculation'
};

// Session States
const SESSION_STATES = {
  ACTIVE: 'active',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  EXPIRED: 'expired',
  ERROR: 'error'
};

// Cost Estimation (USD per 1K tokens)
const OPENAI_COSTS = {
  'gpt-4-1106-preview': {
    input: 0.01,
    output: 0.03
  },
  'gpt-4': {
    input: 0.03,
    output: 0.06
  },
  'gpt-3.5-turbo': {
    input: 0.001,
    output: 0.002
  }
};

module.exports = {
  AGENT_TYPES,
  AGENT_STATES,
  TASK_TYPES,
  TASK_STATUS,
  INDIAN_BLUE_FLAG_BEACHES,
  TRAVEL_PREFERENCES,
  API_RESPONSE_CODES,
  ERROR_TYPES,
  TOOL_NAMES,
  SESSION_STATES,
  OPENAI_COSTS
};
