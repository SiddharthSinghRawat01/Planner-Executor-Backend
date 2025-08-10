const axios = require('axios');
const { INDIAN_BLUE_FLAG_BEACHES, TOOL_NAMES } = require('../utils/constants');
const logger = require('../config/logger');
const config = require('../config/environment');

/**
 * Beach Research Tool - Fetches information about Indian blue flag beaches
 */
class BeachResearchTool {
  constructor() {
    this.name = TOOL_NAMES.BEACH_RESEARCH;
    this.description = 'Research blue flag beaches in India with detailed information including location, features, activities, and travel requirements';
    
    // Tool schema for function calling
    this.schema = {
      type: 'function',
      function: {
        name: this.name,
        description: this.description,
        parameters: {
          type: 'object',
          properties: {
            region: {
              type: 'string',
              description: 'Specific region or state to focus on (optional)',
              enum: ['Gujarat', 'Karnataka', 'Kerala', 'Odisha', 'Puducherry', 'Daman and Diu', 'Andaman and Nicobar Islands', 'all']
            },
            activities: {
              type: 'array',
              items: { type: 'string' },
              description: 'Preferred activities to filter beaches by'
            },
            maxResults: {
              type: 'number',
              description: 'Maximum number of beaches to return (default: 5)',
              minimum: 1,
              maximum: 20
            }
          },
          required: []
        }
      }
    };
  }

  /**
   * Execute beach research
   * @param {Object} parameters - Tool parameters
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Beach research results
   */
  async execute(parameters = {}, sessionId) {
    const startTime = Date.now();
    
    try {
      logger.info('Executing beach research', { 
        sessionId, 
        parameters,
        toolName: this.name 
      });

      const {
        region = 'all',
        activities = [],
        maxResults = 5
      } = parameters;

      // Filter beaches based on parameters
      let beaches = [...INDIAN_BLUE_FLAG_BEACHES];

      // Filter by region
      if (region !== 'all') {
        beaches = beaches.filter(beach => 
          beach.state.toLowerCase() === region.toLowerCase()
        );
      }

      // Filter by activities
      if (activities.length > 0) {
        beaches = beaches.filter(beach =>
          activities.some(activity =>
            beach.activities.some(beachActivity =>
              beachActivity.toLowerCase().includes(activity.toLowerCase())
            )
          )
        );
      }

      // Limit results
      beaches = beaches.slice(0, maxResults);

      // Enrich beach data with additional information
      const enrichedBeaches = await Promise.all(
        beaches.map(beach => this.enrichBeachData(beach, sessionId))
      );

      const result = {
        success: true,
        beaches: enrichedBeaches,
        totalFound: enrichedBeaches.length,
        searchCriteria: {
          region,
          activities,
          maxResults
        },
        recommendations: this.generateRecommendations(enrichedBeaches, parameters),
        metadata: {
          searchedAt: new Date().toISOString(),
          source: 'Indian Blue Flag Beach Database'
        }
      };

      const duration = Date.now() - startTime;
      logger.logToolExecution(this.name, sessionId, parameters, result, duration);

      return result;

    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error('Beach research tool failed', {
        sessionId,
        toolName: this.name,
        error: error.message,
        duration
      });

      return {
        success: false,
        error: error.message,
        beaches: [],
        totalFound: 0
      };
    }
  }

  /**
   * Enrich beach data with additional information
   * @param {Object} beach - Basic beach data
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Enriched beach data
   */
  async enrichBeachData(beach, sessionId) {
    try {
      // Add travel information
      const travelInfo = this.getTravelInfo(beach);
      
      // Add seasonal information
      const seasonalInfo = this.getSeasonalInfo(beach);
      
      // Add accommodation suggestions
      const nearbyAccommodations = this.getNearbyAccommodations(beach);
      
      // Add cost estimates
      const costEstimates = this.getCostEstimates(beach);

      return {
        ...beach,
        travelInfo,
        seasonalInfo,
        nearbyAccommodations,
        costEstimates,
        rating: this.calculateBeachRating(beach),
        bestTimeToVisit: this.getBestTimeToVisit(beach),
        accessibility: this.getAccessibilityInfo(beach),
        safetyInfo: this.getSafetyInfo(beach)
      };

    } catch (error) {
      logger.warn('Failed to enrich beach data', {
        sessionId,
        beachName: beach.name,
        error: error.message
      });
      
      return beach; // Return basic data if enrichment fails
    }
  }

  /**
   * Get travel information for a beach
   * @param {Object} beach - Beach data
   * @returns {Object} Travel information
   */
  getTravelInfo(beach) {
    const travelData = {
      'Shivrajpur Beach': {
        nearestAirport: 'Jamnagar Airport (90 km)',
        nearestRailway: 'Dwarka Railway Station (12 km)',
        roadAccess: 'Well connected by road from major Gujarat cities',
        localTransport: ['Auto-rickshaw', 'Taxi', 'Bus']
      },
      'Ghoghla Beach': {
        nearestAirport: 'Diu Airport (8 km)',
        nearestRailway: 'Veraval Railway Station (90 km)',
        roadAccess: 'Connected via NH-8E',
        localTransport: ['Auto-rickshaw', 'Taxi', 'Bicycle rental']
      },
      'Kasarkod Beach': {
        nearestAirport: 'Goa Airport (60 km)',
        nearestRailway: 'Karwar Railway Station (15 km)',
        roadAccess: 'NH-66 connectivity',
        localTransport: ['Auto-rickshaw', 'Taxi', 'Bus']
      },
      'Padubidri Beach': {
        nearestAirport: 'Mangalore Airport (60 km)',
        nearestRailway: 'Udupi Railway Station (25 km)',
        roadAccess: 'NH-66 connectivity',
        localTransport: ['Auto-rickshaw', 'Taxi', 'Bus']
      },
      'Kappad Beach': {
        nearestAirport: 'Calicut Airport (25 km)',
        nearestRailway: 'Kozhikode Railway Station (16 km)',
        roadAccess: 'Well connected by road',
        localTransport: ['Auto-rickshaw', 'Taxi', 'Bus']
      },
      'Eden Beach': {
        nearestAirport: 'Puducherry Airport (7 km)',
        nearestRailway: 'Villupuram Railway Station (38 km)',
        roadAccess: 'ECR (East Coast Road) connectivity',
        localTransport: ['Auto-rickshaw', 'Taxi', 'Bicycle rental']
      },
      'Golden Beach': {
        nearestAirport: 'Bhubaneswar Airport (60 km)',
        nearestRailway: 'Puri Railway Station (2 km)',
        roadAccess: 'NH-203 connectivity',
        localTransport: ['Auto-rickshaw', 'Taxi', 'Cycle rickshaw']
      },
      'Radhanagar Beach': {
        nearestAirport: 'Port Blair Airport (54 km)',
        nearestRailway: 'No railway connectivity',
        roadAccess: 'Ferry from Port Blair + road transport',
        localTransport: ['Auto-rickshaw', 'Taxi', 'Scooter rental']
      }
    };

    return travelData[beach.name] || {
      nearestAirport: 'Information not available',
      nearestRailway: 'Information not available',
      roadAccess: 'Check local transport options',
      localTransport: ['Auto-rickshaw', 'Taxi']
    };
  }

  /**
   * Get seasonal information for a beach
   * @param {Object} beach - Beach data
   * @returns {Object} Seasonal information
   */
  getSeasonalInfo(beach) {
    // General seasonal patterns for Indian coastal regions
    const seasonalPatterns = {
      'Gujarat': {
        bestMonths: ['October', 'November', 'December', 'January', 'February', 'March'],
        avoidMonths: ['June', 'July', 'August', 'September'],
        peakSeason: 'November to February',
        monsoon: 'June to September'
      },
      'Karnataka': {
        bestMonths: ['October', 'November', 'December', 'January', 'February', 'March'],
        avoidMonths: ['June', 'July', 'August', 'September'],
        peakSeason: 'December to February',
        monsoon: 'June to September'
      },
      'Kerala': {
        bestMonths: ['October', 'November', 'December', 'January', 'February', 'March', 'April'],
        avoidMonths: ['June', 'July', 'August'],
        peakSeason: 'December to March',
        monsoon: 'June to August'
      },
      'Odisha': {
        bestMonths: ['October', 'November', 'December', 'January', 'February', 'March'],
        avoidMonths: ['June', 'July', 'August', 'September'],
        peakSeason: 'November to February',
        monsoon: 'June to September'
      },
      'Puducherry': {
        bestMonths: ['October', 'November', 'December', 'January', 'February', 'March'],
        avoidMonths: ['June', 'July', 'August'],
        peakSeason: 'December to February',
        monsoon: 'June to August'
      },
      'Daman and Diu': {
        bestMonths: ['October', 'November', 'December', 'January', 'February', 'March'],
        avoidMonths: ['June', 'July', 'August', 'September'],
        peakSeason: 'November to February',
        monsoon: 'June to September'
      },
      'Andaman and Nicobar Islands': {
        bestMonths: ['October', 'November', 'December', 'January', 'February', 'March', 'April'],
        avoidMonths: ['May', 'June', 'July', 'August', 'September'],
        peakSeason: 'December to March',
        monsoon: 'May to September'
      }
    };

    return seasonalPatterns[beach.state] || seasonalPatterns['Karnataka'];
  }

  /**
   * Get nearby accommodation suggestions
   * @param {Object} beach - Beach data
   * @returns {Array} Accommodation suggestions
   */
  getNearbyAccommodations(beach) {
    // Mock accommodation data - in production, this would call external APIs
    const accommodationTypes = [
      {
        type: 'Luxury Resort',
        priceRange: '₹8,000 - ₹15,000 per night',
        distance: '0.5 - 2 km from beach',
        amenities: ['Beach access', 'Spa', 'Pool', 'Restaurant']
      },
      {
        type: 'Beach Hotel',
        priceRange: '₹3,000 - ₹8,000 per night',
        distance: '0.2 - 1 km from beach',
        amenities: ['Sea view', 'Restaurant', 'Room service']
      },
      {
        type: 'Guesthouse',
        priceRange: '₹1,500 - ₹3,000 per night',
        distance: '0.5 - 2 km from beach',
        amenities: ['Basic amenities', 'Local experience']
      },
      {
        type: 'Homestay',
        priceRange: '₹1,000 - ₹2,500 per night',
        distance: '1 - 3 km from beach',
        amenities: ['Home-cooked meals', 'Cultural experience']
      }
    ];

    return accommodationTypes;
  }

  /**
   * Get cost estimates for visiting a beach
   * @param {Object} beach - Beach data
   * @returns {Object} Cost estimates
   */
  getCostEstimates(beach) {
    return {
      entryFee: beach.name === 'Radhanagar Beach' ? '₹30 per person' : 'Free',
      parkingFee: '₹20 - ₹50 per vehicle',
      foodCosts: {
        budget: '₹200 - ₹400 per person per day',
        moderate: '₹400 - ₹800 per person per day',
        luxury: '₹800 - ₹1,500 per person per day'
      },
      activityCosts: {
        waterSports: '₹500 - ₹2,000 per activity',
        boatRides: '₹300 - ₹800 per person',
        photography: '₹200 - ₹500 for professional shoots'
      },
      transportCosts: {
        localTransport: '₹100 - ₹500 per day',
        autoRickshaw: '₹10 - ₹15 per km',
        taxi: '₹15 - ₹25 per km'
      }
    };
  }

  /**
   * Calculate beach rating based on features
   * @param {Object} beach - Beach data
   * @returns {number} Rating out of 5
   */
  calculateBeachRating(beach) {
    let rating = 3.5; // Base rating for blue flag beaches
    
    // Bonus for unique features
    if (beach.features.includes('Crystal clear water')) rating += 0.3;
    if (beach.features.includes('White sand')) rating += 0.2;
    if (beach.features.includes('Historical significance')) rating += 0.2;
    if (beach.activities.length > 3) rating += 0.2;
    
    return Math.min(5, Math.round(rating * 10) / 10);
  }

  /**
   * Get best time to visit
   * @param {Object} beach - Beach data
   * @returns {string} Best time to visit
   */
  getBestTimeToVisit(beach) {
    const seasonalInfo = this.getSeasonalInfo(beach);
    return seasonalInfo.peakSeason;
  }

  /**
   * Get accessibility information
   * @param {Object} beach - Beach data
   * @returns {Object} Accessibility information
   */
  getAccessibilityInfo(beach) {
    return {
      wheelchairAccess: 'Limited - check with local authorities',
      parkingAvailable: true,
      publicToilets: true,
      changingRooms: true,
      firstAid: true,
      lifeguards: beach.features.includes('Safety measures')
    };
  }

  /**
   * Get safety information
   * @param {Object} beach - Beach data
   * @returns {Object} Safety information
   */
  getSafetyInfo(beach) {
    return {
      lifeguardService: beach.features.includes('Safety measures'),
      emergencyContact: '108 (Emergency Services)',
      safeSwimmingZones: 'Marked areas available',
      warningFlags: 'Standard beach warning flag system',
      medicalFacilities: 'Basic first aid available on-site'
    };
  }

  /**
   * Generate recommendations based on search results
   * @param {Array} beaches - Beach results
   * @param {Object} parameters - Search parameters
   * @returns {Object} Recommendations
   */
  generateRecommendations(beaches, parameters) {
    const recommendations = {
      topPicks: [],
      budgetFriendly: [],
      luxuryOptions: [],
      familyFriendly: [],
      adventureSeeker: []
    };

    beaches.forEach(beach => {
      // Top picks (highest rated)
      if (beach.rating >= 4.5) {
        recommendations.topPicks.push(beach.name);
      }

      // Budget friendly
      if (['Gujarat', 'Odisha', 'Daman and Diu'].includes(beach.state)) {
        recommendations.budgetFriendly.push(beach.name);
      }

      // Luxury options
      if (['Andaman and Nicobar Islands', 'Kerala'].includes(beach.state)) {
        recommendations.luxuryOptions.push(beach.name);
      }

      // Family friendly
      if (beach.features.includes('Safety measures')) {
        recommendations.familyFriendly.push(beach.name);
      }

      // Adventure seeker
      if (beach.activities.includes('Water sports') || beach.activities.includes('Scuba diving')) {
        recommendations.adventureSeeker.push(beach.name);
      }
    });

    return recommendations;
  }
}

module.exports = BeachResearchTool;
