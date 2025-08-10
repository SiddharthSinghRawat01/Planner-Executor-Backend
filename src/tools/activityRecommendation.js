const { TOOL_NAMES, TRAVEL_PREFERENCES } = require('../utils/constants');
const logger = require('../config/logger');

/**
 * Activity Recommendation Tool - Recommends activities based on location, preferences, and weather
 */
class ActivityRecommendationTool {
  constructor() {
    this.name = TOOL_NAMES.ACTIVITY_RECOMMENDATION;
    this.description = 'Recommend activities and experiences for beach destinations based on preferences, weather, and local attractions';
    
    // Tool schema for function calling
    this.schema = {
      type: 'function',
      function: {
        name: this.name,
        description: this.description,
        parameters: {
          type: 'object',
          properties: {
            location: {
              type: 'string',
              description: 'Beach location to recommend activities for'
            },
            preferences: {
              type: 'array',
              items: { type: 'string' },
              description: 'Activity preferences (swimming, water_sports, sightseeing, cultural, adventure, relaxation, photography, food_tourism)'
            },
            duration: {
              type: 'number',
              description: 'Trip duration in days',
              minimum: 1,
              maximum: 30
            },
            budget: {
              type: 'string',
              description: 'Budget category',
              enum: ['budget', 'moderate', 'luxury']
            },
            groupType: {
              type: 'string',
              description: 'Type of travel group',
              enum: ['solo', 'couple', 'family', 'friends', 'business']
            },
            weatherConditions: {
              type: 'object',
              description: 'Current weather conditions to consider for recommendations'
            },
            maxActivities: {
              type: 'number',
              description: 'Maximum number of activities to recommend (default: 15)',
              minimum: 5,
              maximum: 50
            }
          },
          required: ['location']
        }
      }
    };
  }

  /**
   * Execute activity recommendation
   * @param {Object} parameters - Tool parameters
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Activity recommendations
   */
  async execute(parameters = {}, sessionId) {
    const startTime = Date.now();
    
    try {
      logger.info('Executing activity recommendation', { 
        sessionId, 
        parameters,
        toolName: this.name 
      });

      const {
        location,
        preferences = [],
        duration = 3,
        budget = 'moderate',
        groupType = 'couple',
        weatherConditions = {},
        maxActivities = 15
      } = parameters;

      // Get base activities for the location
      const baseActivities = this.getBaseActivitiesForLocation(location);
      
      // Filter activities based on preferences
      const filteredActivities = this.filterActivitiesByPreferences(baseActivities, preferences);
      
      // Adjust activities based on weather
      const weatherAdjustedActivities = this.adjustActivitiesForWeather(filteredActivities, weatherConditions);
      
      // Customize for group type
      const groupCustomizedActivities = this.customizeForGroupType(weatherAdjustedActivities, groupType);
      
      // Apply budget filtering
      const budgetFilteredActivities = this.filterActivitiesByBudget(groupCustomizedActivities, budget);
      
      // Score and sort activities
      const scoredActivities = this.scoreActivities(budgetFilteredActivities, parameters);
      
      // Generate daily recommendations
      const dailyRecommendations = this.generateDailyRecommendations(scoredActivities, duration);
      
      // Create activity categories
      const categorizedActivities = this.categorizeActivities(scoredActivities);

      const result = {
        success: true,
        activities: scoredActivities.slice(0, maxActivities),
        totalFound: scoredActivities.length,
        dailyRecommendations: dailyRecommendations,
        categories: categorizedActivities,
        searchCriteria: {
          location,
          preferences,
          duration,
          budget,
          groupType,
          maxActivities
        },
        tips: this.generateActivityTips(location, preferences, groupType),
        bestTimes: this.getBestTimesForActivities(location),
        metadata: {
          recommendedAt: new Date().toISOString(),
          source: 'Activity Recommendation Engine'
        }
      };

      const duration_ms = Date.now() - startTime;
      logger.logToolExecution(this.name, sessionId, parameters, result, duration_ms);

      return result;

    } catch (error) {
      const duration_ms = Date.now() - startTime;
      logger.error('Activity recommendation tool failed', {
        sessionId,
        toolName: this.name,
        error: error.message,
        duration: duration_ms
      });

      return {
        success: false,
        error: error.message,
        activities: [],
        totalFound: 0
      };
    }
  }

  /**
   * Get base activities for a location
   * @param {string} location - Location name
   * @returns {Array} Base activities
   */
  getBaseActivitiesForLocation(location) {
    const commonBeachActivities = [
      {
        id: 'swimming',
        name: 'Swimming',
        category: 'water_sports',
        description: 'Enjoy swimming in the clean blue flag waters',
        duration: '1-3 hours',
        difficulty: 'easy',
        cost: { budget: 0, moderate: 0, luxury: 0 },
        bestTime: 'morning, evening',
        weatherDependent: true,
        groupSuitability: ['solo', 'couple', 'family', 'friends'],
        equipment: 'swimwear',
        safety: 'Follow lifeguard instructions'
      },
      {
        id: 'beach_walk',
        name: 'Beach Walking',
        category: 'relaxation',
        description: 'Peaceful walks along the pristine shoreline',
        duration: '30 minutes - 2 hours',
        difficulty: 'easy',
        cost: { budget: 0, moderate: 0, luxury: 0 },
        bestTime: 'sunrise, sunset',
        weatherDependent: false,
        groupSuitability: ['solo', 'couple', 'family', 'friends'],
        equipment: 'comfortable footwear',
        safety: 'Watch for tides'
      },
      {
        id: 'water_sports',
        name: 'Water Sports',
        category: 'adventure',
        description: 'Jet skiing, parasailing, banana boat rides',
        duration: '30 minutes - 2 hours',
        difficulty: 'moderate',
        cost: { budget: 1500, moderate: 2500, luxury: 4000 },
        bestTime: 'morning, afternoon',
        weatherDependent: true,
        groupSuitability: ['couple', 'friends'],
        equipment: 'provided by operator',
        safety: 'Professional supervision required'
      },
      {
        id: 'snorkeling',
        name: 'Snorkeling',
        category: 'adventure',
        description: 'Explore underwater marine life',
        duration: '1-3 hours',
        difficulty: 'moderate',
        cost: { budget: 800, moderate: 1200, luxury: 2000 },
        bestTime: 'morning',
        weatherDependent: true,
        groupSuitability: ['solo', 'couple', 'friends'],
        equipment: 'mask, snorkel, fins (rental available)',
        safety: 'Basic swimming skills required'
      },
      {
        id: 'beach_volleyball',
        name: 'Beach Volleyball',
        category: 'sports',
        description: 'Fun beach volleyball games',
        duration: '1-2 hours',
        difficulty: 'moderate',
        cost: { budget: 200, moderate: 300, luxury: 500 },
        bestTime: 'morning, evening',
        weatherDependent: false,
        groupSuitability: ['friends', 'family'],
        equipment: 'volleyball, net (usually available)',
        safety: 'Warm up before playing'
      },
      {
        id: 'sunset_viewing',
        name: 'Sunset Viewing',
        category: 'photography',
        description: 'Watch spectacular sunsets over the ocean',
        duration: '1 hour',
        difficulty: 'easy',
        cost: { budget: 0, moderate: 0, luxury: 0 },
        bestTime: 'evening',
        weatherDependent: true,
        groupSuitability: ['solo', 'couple', 'family', 'friends'],
        equipment: 'camera (optional)',
        safety: 'None'
      },
      {
        id: 'local_cuisine',
        name: 'Local Cuisine Tasting',
        category: 'food_tourism',
        description: 'Try authentic local seafood and regional dishes',
        duration: '1-2 hours',
        difficulty: 'easy',
        cost: { budget: 500, moderate: 1000, luxury: 2500 },
        bestTime: 'lunch, dinner',
        weatherDependent: false,
        groupSuitability: ['solo', 'couple', 'family', 'friends'],
        equipment: 'none',
        safety: 'Choose reputable restaurants'
      },
      {
        id: 'fishing',
        name: 'Fishing Experience',
        category: 'adventure',
        description: 'Traditional fishing with local fishermen',
        duration: '3-6 hours',
        difficulty: 'moderate',
        cost: { budget: 1200, moderate: 2000, luxury: 3500 },
        bestTime: 'early morning',
        weatherDependent: true,
        groupSuitability: ['solo', 'couple', 'friends'],
        equipment: 'provided by operator',
        safety: 'Life jacket mandatory'
      },
      {
        id: 'cultural_tour',
        name: 'Cultural Heritage Tour',
        category: 'cultural',
        description: 'Visit local temples, museums, and historical sites',
        duration: '2-4 hours',
        difficulty: 'easy',
        cost: { budget: 300, moderate: 600, luxury: 1200 },
        bestTime: 'morning, afternoon',
        weatherDependent: false,
        groupSuitability: ['solo', 'couple', 'family', 'friends'],
        equipment: 'comfortable walking shoes',
        safety: 'Respect local customs'
      },
      {
        id: 'spa_wellness',
        name: 'Spa & Wellness',
        category: 'relaxation',
        description: 'Rejuvenating spa treatments and wellness activities',
        duration: '1-3 hours',
        difficulty: 'easy',
        cost: { budget: 1500, moderate: 3000, luxury: 6000 },
        bestTime: 'afternoon, evening',
        weatherDependent: false,
        groupSuitability: ['solo', 'couple'],
        equipment: 'none',
        safety: 'Inform about allergies'
      }
    ];

    // Add location-specific activities
    const locationSpecificActivities = this.getLocationSpecificActivities(location);
    
    return [...commonBeachActivities, ...locationSpecificActivities];
  }

  /**
   * Get location-specific activities
   * @param {string} location - Location name
   * @returns {Array} Location-specific activities
   */
  getLocationSpecificActivities(location) {
    const locationActivities = {
      'dwarka': [
        {
          id: 'dwarka_temple',
          name: 'Dwarkadhish Temple Visit',
          category: 'cultural',
          description: 'Visit the famous Krishna temple',
          duration: '2-3 hours',
          difficulty: 'easy',
          cost: { budget: 100, moderate: 200, luxury: 500 },
          bestTime: 'morning',
          weatherDependent: false,
          groupSuitability: ['solo', 'couple', 'family', 'friends'],
          equipment: 'modest clothing',
          safety: 'Follow temple rules'
        }
      ],
      'diu': [
        {
          id: 'diu_fort',
          name: 'Diu Fort Exploration',
          category: 'sightseeing',
          description: 'Explore Portuguese colonial fort',
          duration: '2-3 hours',
          difficulty: 'easy',
          cost: { budget: 50, moderate: 100, luxury: 200 },
          bestTime: 'morning, evening',
          weatherDependent: false,
          groupSuitability: ['solo', 'couple', 'family', 'friends'],
          equipment: 'camera, water bottle',
          safety: 'Watch your step on old structures'
        }
      ],
      'havelock island': [
        {
          id: 'scuba_diving',
          name: 'Scuba Diving',
          category: 'adventure',
          description: 'World-class scuba diving experience',
          duration: '3-4 hours',
          difficulty: 'advanced',
          cost: { budget: 3500, moderate: 5000, luxury: 8000 },
          bestTime: 'morning',
          weatherDependent: true,
          groupSuitability: ['solo', 'couple', 'friends'],
          equipment: 'provided by dive center',
          safety: 'Certification required'
        }
      ]
    };

    const key = location.toLowerCase();
    return locationActivities[key] || [];
  }

  /**
   * Filter activities by preferences
   * @param {Array} activities - All activities
   * @param {Array} preferences - User preferences
   * @returns {Array} Filtered activities
   */
  filterActivitiesByPreferences(activities, preferences) {
    if (preferences.length === 0) return activities;
    
    return activities.filter(activity => 
      preferences.includes(activity.category) || 
      preferences.some(pref => activity.name.toLowerCase().includes(pref.toLowerCase()))
    );
  }

  /**
   * Adjust activities based on weather conditions
   * @param {Array} activities - Activities to adjust
   * @param {Object} weatherConditions - Weather data
   * @returns {Array} Weather-adjusted activities
   */
  adjustActivitiesForWeather(activities, weatherConditions) {
    if (!weatherConditions || !weatherConditions.condition) {
      return activities;
    }

    return activities.map(activity => {
      let suitability = 1.0;
      
      // Reduce suitability for weather-dependent activities in bad weather
      if (activity.weatherDependent) {
        if (weatherConditions.condition === 'Rain') {
          suitability = 0.2;
        } else if (weatherConditions.condition === 'Clouds') {
          suitability = 0.7;
        } else if (weatherConditions.windSpeed > 15) {
          suitability = 0.6;
        }
      }
      
      return {
        ...activity,
        weatherSuitability: suitability,
        weatherNote: this.getWeatherNote(activity, weatherConditions)
      };
    });
  }

  /**
   * Get weather note for activity
   * @param {Object} activity - Activity data
   * @param {Object} weather - Weather conditions
   * @returns {string} Weather note
   */
  getWeatherNote(activity, weather) {
    if (!activity.weatherDependent) return '';
    
    if (weather.condition === 'Rain') {
      return 'Not recommended due to rain';
    } else if (weather.condition === 'Clear') {
      return 'Perfect weather conditions';
    } else if (weather.windSpeed > 15) {
      return 'Windy conditions - exercise caution';
    }
    
    return 'Good weather conditions';
  }

  /**
   * Customize activities for group type
   * @param {Array} activities - Activities to customize
   * @param {string} groupType - Type of group
   * @returns {Array} Customized activities
   */
  customizeForGroupType(activities, groupType) {
    return activities.map(activity => {
      let suitability = activity.groupSuitability.includes(groupType) ? 1.0 : 0.5;
      
      // Boost certain activities for specific groups
      if (groupType === 'family' && activity.category === 'cultural') suitability += 0.2;
      if (groupType === 'couple' && activity.category === 'relaxation') suitability += 0.3;
      if (groupType === 'friends' && activity.category === 'adventure') suitability += 0.2;
      if (groupType === 'solo' && activity.category === 'photography') suitability += 0.2;
      
      return {
        ...activity,
        groupSuitability: Math.min(1.0, suitability)
      };
    });
  }

  /**
   * Filter activities by budget
   * @param {Array} activities - Activities to filter
   * @param {string} budget - Budget category
   * @returns {Array} Budget-filtered activities
   */
  filterActivitiesByBudget(activities, budget) {
    return activities.filter(activity => {
      const cost = activity.cost[budget];
      
      // Budget limits
      const budgetLimits = {
        budget: 2000,
        moderate: 5000,
        luxury: 10000
      };
      
      return cost <= budgetLimits[budget];
    });
  }

  /**
   * Score activities based on various factors
   * @param {Array} activities - Activities to score
   * @param {Object} parameters - Original parameters
   * @returns {Array} Scored and sorted activities
   */
  scoreActivities(activities, parameters) {
    return activities.map(activity => {
      let score = 0.5; // Base score
      
      // Weather suitability
      if (activity.weatherSuitability) score += activity.weatherSuitability * 0.3;
      
      // Group suitability
      if (activity.groupSuitability) score += activity.groupSuitability * 0.2;
      
      // Preference match
      if (parameters.preferences && parameters.preferences.includes(activity.category)) {
        score += 0.3;
      }
      
      // Difficulty appropriateness
      if (activity.difficulty === 'easy') score += 0.1;
      
      return {
        ...activity,
        score: Math.min(1.0, score)
      };
    }).sort((a, b) => b.score - a.score);
  }

  /**
   * Generate daily activity recommendations
   * @param {Array} activities - Scored activities
   * @param {number} duration - Trip duration
   * @returns {Array} Daily recommendations
   */
  generateDailyRecommendations(activities, duration) {
    const dailyRecommendations = [];
    const activitiesPerDay = Math.ceil(activities.length / duration);
    
    for (let day = 1; day <= duration; day++) {
      const dayActivities = activities.slice((day - 1) * activitiesPerDay, day * activitiesPerDay);
      
      dailyRecommendations.push({
        day: day,
        theme: this.getDayTheme(day, duration),
        activities: dayActivities.slice(0, 4), // Max 4 activities per day
        timeSlots: {
          morning: dayActivities.filter(a => a.bestTime.includes('morning')).slice(0, 2),
          afternoon: dayActivities.filter(a => a.bestTime.includes('afternoon')).slice(0, 2),
          evening: dayActivities.filter(a => a.bestTime.includes('evening')).slice(0, 2)
        }
      });
    }
    
    return dailyRecommendations;
  }

  /**
   * Get theme for a specific day
   * @param {number} day - Day number
   * @param {number} totalDays - Total trip duration
   * @returns {string} Day theme
   */
  getDayTheme(day, totalDays) {
    if (day === 1) return 'Arrival & Beach Exploration';
    if (day === totalDays) return 'Relaxation & Departure';
    if (day === 2) return 'Adventure & Water Sports';
    if (day === 3) return 'Cultural & Sightseeing';
    return `Day ${day} - Mixed Activities`;
  }

  /**
   * Categorize activities
   * @param {Array} activities - Activities to categorize
   * @returns {Object} Categorized activities
   */
  categorizeActivities(activities) {
    const categories = {};
    
    activities.forEach(activity => {
      if (!categories[activity.category]) {
        categories[activity.category] = [];
      }
      categories[activity.category].push(activity);
    });
    
    return categories;
  }

  /**
   * Generate activity tips
   * @param {string} location - Location name
   * @param {Array} preferences - User preferences
   * @param {string} groupType - Group type
   * @returns {Array} Activity tips
   */
  generateActivityTips(location, preferences, groupType) {
    const tips = [
      'Book water sports activities in advance during peak season',
      'Carry sunscreen and stay hydrated during outdoor activities',
      'Check weather conditions before planning water-based activities',
      'Respect local customs when visiting cultural sites',
      'Negotiate prices for activities not having fixed rates'
    ];

    // Add group-specific tips
    if (groupType === 'family') {
      tips.push('Choose activities suitable for all age groups');
      tips.push('Keep emergency contacts handy when traveling with children');
    }

    if (preferences.includes('adventure')) {
      tips.push('Ensure you have proper insurance for adventure activities');
      tips.push('Follow all safety instructions provided by activity operators');
    }

    return tips;
  }

  /**
   * Get best times for activities
   * @param {string} location - Location name
   * @returns {Object} Best times information
   */
  getBestTimesForActivities(location) {
    return {
      morning: '6:00 AM - 10:00 AM (Cool weather, less crowded)',
      afternoon: '2:00 PM - 5:00 PM (Good for indoor/cultural activities)',
      evening: '5:00 PM - 8:00 PM (Perfect for sunset activities)',
      avoid: '11:00 AM - 2:00 PM (Peak sun, very hot)'
    };
  }
}

module.exports = ActivityRecommendationTool;
