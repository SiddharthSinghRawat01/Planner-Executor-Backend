const { TOOL_NAMES } = require('../utils/constants');
const TripPlan = require('../models/TripPlan');
const logger = require('../config/logger');

/**
 * Itinerary Generation Tool - Creates detailed day-by-day itineraries
 */
class ItineraryGenerationTool {
  constructor() {
    this.name = TOOL_NAMES.ITINERARY_GENERATION;
    this.description = 'Generate detailed day-by-day itineraries based on research data, activities, and accommodations';
    
    // Tool schema for function calling
    this.schema = {
      type: 'function',
      function: {
        name: this.name,
        description: this.description,
        parameters: {
          type: 'object',
          properties: {
            tripContext: {
              type: 'object',
              description: 'Trip context including destination, duration, dates, travelers'
            },
            beaches: {
              type: 'array',
              items: { type: 'object' },
              description: 'Selected beaches data'
            },
            accommodations: {
              type: 'array',
              items: { type: 'object' },
              description: 'Selected accommodations'
            },
            activities: {
              type: 'array',
              items: { type: 'object' },
              description: 'Recommended activities'
            },
            preferences: {
              type: 'object',
              description: 'User preferences for the trip'
            },
            weatherData: {
              type: 'object',
              description: 'Weather forecast for the trip dates'
            }
          },
          required: ['tripContext']
        }
      }
    };
  }

  /**
   * Execute itinerary generation
   * @param {Object} parameters - Tool parameters
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Generated itinerary
   */
  async execute(parameters = {}, sessionId) {
    const startTime = Date.now();
    
    try {
      logger.info('Executing itinerary generation', { 
        sessionId, 
        parameters: { ...parameters, beaches: parameters.beaches?.length, activities: parameters.activities?.length },
        toolName: this.name 
      });

      const {
        tripContext,
        beaches = [],
        accommodations = [],
        activities = [],
        preferences = {},
        weatherData = {}
      } = parameters;

      // Create trip plan instance
      const tripPlan = new TripPlan(sessionId, tripContext);
      
      // Set basic trip information
      this.setTripBasicInfo(tripPlan, tripContext, beaches);
      
      // Generate daily itinerary
      const dailyItinerary = this.generateDailyItinerary({
        tripPlan,
        beaches,
        activities,
        accommodations,
        preferences,
        weatherData
      });
      
      // Add accommodations to trip plan
      this.addAccommodationsToTrip(tripPlan, accommodations);
      
      // Add activities to trip plan
      this.addActivitiesToTrip(tripPlan, activities);
      
      // Generate recommendations
      const recommendations = this.generateTripRecommendations(tripPlan, parameters);
      
      // Calculate completeness
      const validation = tripPlan.validate();

      const result = {
        success: true,
        itinerary: tripPlan.getDetailedItinerary(),
        summary: tripPlan.getSummary(),
        validation: validation,
        recommendations: recommendations,
        exportOptions: this.getExportOptions(tripPlan),
        metadata: {
          generatedAt: new Date().toISOString(),
          source: 'Itinerary Generation Engine',
          version: tripPlan.version
        }
      };

      const duration = Date.now() - startTime;
      logger.logToolExecution(this.name, sessionId, parameters, result, duration);

      return result;

    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error('Itinerary generation tool failed', {
        sessionId,
        toolName: this.name,
        error: error.message,
        duration
      });

      return {
        success: false,
        error: error.message,
        itinerary: null
      };
    }
  }

  /**
   * Set basic trip information
   * @param {TripPlan} tripPlan - Trip plan instance
   * @param {Object} tripContext - Trip context
   * @param {Array} beaches - Selected beaches
   */
  setTripBasicInfo(tripPlan, tripContext, beaches) {
    const primaryBeach = beaches[0];
    
    tripPlan.title = `${tripContext.duration}-Day Blue Flag Beach Adventure`;
    tripPlan.description = `Explore the pristine blue flag beaches of ${tripContext.destination || 'India'} with carefully curated activities and experiences.`;
    
    if (primaryBeach) {
      tripPlan.title = `${tripContext.duration}-Day ${primaryBeach.name} Experience`;
      tripPlan.description = `Discover ${primaryBeach.name} in ${primaryBeach.state} with ${tripContext.duration} days of beach activities, local culture, and relaxation.`;
    }
  }

  /**
   * Generate daily itinerary
   * @param {Object} params - Generation parameters
   * @returns {Array} Daily itinerary
   */
  generateDailyItinerary(params) {
    const { tripPlan, beaches, activities, accommodations, preferences, weatherData } = params;
    const duration = tripPlan.duration;
    
    for (let day = 1; day <= duration; day++) {
      const dayTheme = this.getDayTheme(day, duration);
      const dayLocation = this.getDayLocation(day, beaches);
      const dayActivities = this.getDayActivities(day, activities, preferences, weatherData);
      const dayAccommodation = this.getDayAccommodation(day, accommodations);
      
      const dayId = tripPlan.addDay(day, dayLocation, dayActivities, dayAccommodation);
      
      // Add meals for the day
      this.addDayMeals(tripPlan, dayId, dayLocation, preferences);
      
      // Add transportation for the day
      this.addDayTransportation(tripPlan, dayId, day, beaches);
    }
    
    return tripPlan.days;
  }

  /**
   * Get theme for a specific day
   * @param {number} day - Day number
   * @param {number} totalDays - Total duration
   * @returns {string} Day theme
   */
  getDayTheme(day, totalDays) {
    const themes = {
      1: 'Arrival & Beach Introduction',
      2: 'Water Sports & Adventure',
      3: 'Cultural Exploration',
      4: 'Relaxation & Wellness',
      5: 'Local Experiences',
      [totalDays]: 'Farewell & Departure'
    };
    
    return themes[day] || `Day ${day} - Beach Activities`;
  }

  /**
   * Get location for a specific day
   * @param {number} day - Day number
   * @param {Array} beaches - Available beaches
   * @returns {string} Day location
   */
  getDayLocation(day, beaches) {
    if (beaches.length === 0) return 'Beach Location';
    
    // Distribute days across available beaches
    const beachIndex = Math.floor((day - 1) / Math.ceil(10 / beaches.length)) % beaches.length;
    return beaches[beachIndex]?.name || beaches[0].name;
  }

  /**
   * Get activities for a specific day
   * @param {number} day - Day number
   * @param {Array} activities - Available activities
   * @param {Object} preferences - User preferences
   * @param {Object} weatherData - Weather data
   * @returns {Array} Day activities
   */
  getDayActivities(day, activities, preferences, weatherData) {
    if (activities.length === 0) return this.getDefaultDayActivities(day);
    
    // Filter activities based on day theme and preferences
    const dayTheme = this.getDayTheme(day, 10);
    let dayActivities = [];
    
    // Morning activity
    const morningActivities = activities.filter(a => 
      a.bestTime && a.bestTime.includes('morning')
    );
    if (morningActivities.length > 0) {
      dayActivities.push({
        ...morningActivities[day % morningActivities.length],
        timeSlot: 'morning',
        startTime: '08:00',
        endTime: '10:00'
      });
    }
    
    // Afternoon activity
    const afternoonActivities = activities.filter(a => 
      a.bestTime && a.bestTime.includes('afternoon')
    );
    if (afternoonActivities.length > 0) {
      dayActivities.push({
        ...afternoonActivities[day % afternoonActivities.length],
        timeSlot: 'afternoon',
        startTime: '14:00',
        endTime: '17:00'
      });
    }
    
    // Evening activity
    const eveningActivities = activities.filter(a => 
      a.bestTime && a.bestTime.includes('evening')
    );
    if (eveningActivities.length > 0) {
      dayActivities.push({
        ...eveningActivities[day % eveningActivities.length],
        timeSlot: 'evening',
        startTime: '18:00',
        endTime: '20:00'
      });
    }
    
    return dayActivities.slice(0, 3); // Max 3 activities per day
  }

  /**
   * Get default activities for a day when no activities are provided
   * @param {number} day - Day number
   * @returns {Array} Default activities
   */
  getDefaultDayActivities(day) {
    const defaultActivities = [
      {
        id: `default_morning_${day}`,
        name: 'Beach Walk',
        timeSlot: 'morning',
        startTime: '07:00',
        endTime: '08:30',
        description: 'Peaceful morning walk along the beach'
      },
      {
        id: `default_afternoon_${day}`,
        name: 'Swimming & Beach Time',
        timeSlot: 'afternoon',
        startTime: '15:00',
        endTime: '17:00',
        description: 'Enjoy swimming and relaxing on the beach'
      },
      {
        id: `default_evening_${day}`,
        name: 'Sunset Viewing',
        timeSlot: 'evening',
        startTime: '18:30',
        endTime: '19:30',
        description: 'Watch the beautiful sunset over the ocean'
      }
    ];
    
    return defaultActivities;
  }

  /**
   * Get accommodation for a specific day
   * @param {number} day - Day number
   * @param {Array} accommodations - Available accommodations
   * @returns {Object|null} Day accommodation
   */
  getDayAccommodation(day, accommodations) {
    if (accommodations.length === 0) return null;
    
    // For simplicity, use the first accommodation for all days
    // In a more complex system, this could vary by location or preferences
    return {
      id: accommodations[0].id,
      name: accommodations[0].name,
      type: accommodations[0].type,
      checkIn: day === 1 ? accommodations[0].checkInTime : null,
      checkOut: null // Will be set on last day
    };
  }

  /**
   * Add meals for a day
   * @param {TripPlan} tripPlan - Trip plan instance
   * @param {string} dayId - Day ID
   * @param {string} location - Day location
   * @param {Object} preferences - User preferences
   */
  addDayMeals(tripPlan, dayId, location, preferences) {
    const day = tripPlan.days.find(d => d.id === dayId);
    if (!day) return;
    
    const meals = [
      {
        type: 'breakfast',
        time: '08:00',
        suggestion: 'Local breakfast at hotel or nearby cafe',
        estimatedCost: 300
      },
      {
        type: 'lunch',
        time: '13:00',
        suggestion: 'Fresh seafood at beachside restaurant',
        estimatedCost: 800
      },
      {
        type: 'dinner',
        time: '20:00',
        suggestion: 'Traditional local cuisine',
        estimatedCost: 1200
      }
    ];
    
    day.meals = meals;
  }

  /**
   * Add transportation for a day
   * @param {TripPlan} tripPlan - Trip plan instance
   * @param {string} dayId - Day ID
   * @param {number} day - Day number
   * @param {Array} beaches - Available beaches
   */
  addDayTransportation(tripPlan, dayId, day, beaches) {
    const dayObj = tripPlan.days.find(d => d.id === dayId);
    if (!dayObj) return;
    
    const transportation = [];
    
    if (day === 1) {
      transportation.push({
        type: 'arrival',
        time: '10:00',
        description: 'Airport/Station to accommodation',
        estimatedCost: 500
      });
    }
    
    // Local transportation for activities
    transportation.push({
      type: 'local',
      description: 'Local transport for daily activities',
      estimatedCost: 300
    });
    
    dayObj.transportation = transportation;
  }

  /**
   * Add accommodations to trip plan
   * @param {TripPlan} tripPlan - Trip plan instance
   * @param {Array} accommodations - Accommodations data
   */
  addAccommodationsToTrip(tripPlan, accommodations) {
    accommodations.forEach(acc => {
      tripPlan.addAccommodation({
        id: acc.id,
        name: acc.name,
        type: acc.type,
        rating: acc.rating,
        pricePerNight: acc.pricePerNight,
        amenities: acc.amenities,
        address: acc.address,
        checkIn: tripPlan.startDate,
        checkOut: tripPlan.endDate,
        totalCost: acc.pricePerNight * tripPlan.duration
      });
    });
  }

  /**
   * Add activities to trip plan
   * @param {TripPlan} tripPlan - Trip plan instance
   * @param {Array} activities - Activities data
   */
  addActivitiesToTrip(tripPlan, activities) {
    activities.forEach(activity => {
      tripPlan.addActivity({
        id: activity.id,
        name: activity.name,
        category: activity.category,
        description: activity.description,
        duration: activity.duration,
        cost: activity.cost,
        difficulty: activity.difficulty,
        equipment: activity.equipment,
        safety: activity.safety
      });
    });
  }

  /**
   * Generate trip recommendations
   * @param {TripPlan} tripPlan - Trip plan instance
   * @param {Object} parameters - Original parameters
   * @returns {Object} Trip recommendations
   */
  generateTripRecommendations(tripPlan, parameters) {
    const recommendations = {
      packingList: this.generatePackingList(parameters),
      localTips: this.generateLocalTips(parameters),
      emergencyContacts: this.generateEmergencyContacts(parameters),
      bestTimeToVisit: this.getBestTimeToVisit(parameters),
      budgetTips: this.generateBudgetTips(parameters)
    };
    
    // Add recommendations to trip plan
    Object.keys(recommendations).forEach(key => {
      tripPlan.addRecommendation(key, recommendations[key]);
    });
    
    return recommendations;
  }

  /**
   * Generate packing list
   * @param {Object} parameters - Trip parameters
   * @returns {Array} Packing list
   */
  generatePackingList(parameters) {
    const essentials = [
      'Swimwear and beach towels',
      'Sunscreen (SPF 30+)',
      'Sunglasses and sun hat',
      'Light cotton clothing',
      'Comfortable walking shoes',
      'Flip-flops or beach sandals',
      'Waterproof phone case',
      'Camera for memories',
      'Personal medications',
      'Insect repellent'
    ];
    
    // Add activity-specific items
    if (parameters.activities?.some(a => a.category === 'adventure')) {
      essentials.push('Quick-dry clothing', 'Water bottle');
    }
    
    if (parameters.activities?.some(a => a.category === 'cultural')) {
      essentials.push('Modest clothing for temples', 'Comfortable walking shoes');
    }
    
    return essentials;
  }

  /**
   * Generate local tips
   * @param {Object} parameters - Trip parameters
   * @returns {Array} Local tips
   */
  generateLocalTips(parameters) {
    return [
      'Respect local customs and traditions',
      'Try local seafood specialties',
      'Bargain politely at local markets',
      'Stay hydrated and use sunscreen',
      'Keep emergency contacts handy',
      'Learn basic local phrases',
      'Carry cash for small vendors',
      'Respect marine life while swimming'
    ];
  }

  /**
   * Generate emergency contacts
   * @param {Object} parameters - Trip parameters
   * @returns {Array} Emergency contacts
   */
  generateEmergencyContacts(parameters) {
    return [
      { service: 'Emergency Services', number: '108' },
      { service: 'Police', number: '100' },
      { service: 'Fire', number: '101' },
      { service: 'Tourist Helpline', number: '1363' },
      { service: 'Medical Emergency', number: '102' }
    ];
  }

  /**
   * Get best time to visit
   * @param {Object} parameters - Trip parameters
   * @returns {string} Best time to visit
   */
  getBestTimeToVisit(parameters) {
    return 'October to March - Pleasant weather with minimal rainfall';
  }

  /**
   * Generate budget tips
   * @param {Object} parameters - Trip parameters
   * @returns {Array} Budget tips
   */
  generateBudgetTips(parameters) {
    return [
      'Book accommodations in advance for better rates',
      'Try local street food for authentic and affordable meals',
      'Use public transport when available',
      'Look for package deals for multiple activities',
      'Carry reusable water bottle to save money',
      'Shop at local markets for souvenirs'
    ];
  }

  /**
   * Get export options for the itinerary
   * @param {TripPlan} tripPlan - Trip plan instance
   * @returns {Array} Export options
   */
  getExportOptions(tripPlan) {
    return [
      {
        format: 'json',
        description: 'Complete itinerary data in JSON format',
        filename: `itinerary-${tripPlan.id}.json`
      },
      {
        format: 'summary',
        description: 'Trip summary with key highlights',
        filename: `trip-summary-${tripPlan.id}.json`
      }
    ];
  }
}

module.exports = ItineraryGenerationTool;
