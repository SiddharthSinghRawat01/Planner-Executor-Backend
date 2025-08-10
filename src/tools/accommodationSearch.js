const axios = require('axios');
const { TOOL_NAMES, TRAVEL_PREFERENCES } = require('../utils/constants');
const logger = require('../config/logger');
const config = require('../config/environment');

/**
 * Accommodation Search Tool - Searches for accommodations near beaches
 */
class AccommodationSearchTool {
  constructor() {
    this.name = TOOL_NAMES.ACCOMMODATION_SEARCH;
    this.description = 'Search for accommodations near blue flag beaches with filtering by budget, type, and amenities';
    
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
              description: 'Beach location or nearby city to search accommodations for'
            },
            checkIn: {
              type: 'string',
              description: 'Check-in date in YYYY-MM-DD format'
            },
            checkOut: {
              type: 'string',
              description: 'Check-out date in YYYY-MM-DD format'
            },
            guests: {
              type: 'number',
              description: 'Number of guests (default: 2)',
              minimum: 1,
              maximum: 10
            },
            budget: {
              type: 'string',
              description: 'Budget category',
              enum: ['budget', 'moderate', 'luxury']
            },
            accommodationType: {
              type: 'string',
              description: 'Type of accommodation preferred',
              enum: ['hotel', 'resort', 'guesthouse', 'homestay', 'camping']
            },
            amenities: {
              type: 'array',
              items: { type: 'string' },
              description: 'Preferred amenities (pool, spa, beach_access, restaurant, etc.)'
            },
            maxResults: {
              type: 'number',
              description: 'Maximum number of results to return (default: 10)',
              minimum: 1,
              maximum: 50
            }
          },
          required: ['location']
        }
      }
    };

    this.apiKey = config.apis.accommodation.key;
    this.apiUrl = config.apis.accommodation.url;
  }

  /**
   * Execute accommodation search
   * @param {Object} parameters - Tool parameters
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Accommodation search results
   */
  async execute(parameters = {}, sessionId) {
    const startTime = Date.now();
    
    try {
      logger.info('Executing accommodation search', { 
        sessionId, 
        parameters,
        toolName: this.name 
      });

      const {
        location,
        checkIn,
        checkOut,
        guests = 2,
        budget = 'moderate',
        accommodationType = 'hotel',
        amenities = [],
        maxResults = 10
      } = parameters;

      // Calculate stay duration
      const duration = checkIn && checkOut ? 
        Math.ceil((new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24)) : 1;

      // Get accommodations for the location
      const accommodations = await this.searchAccommodations({
        location,
        checkIn,
        checkOut,
        guests,
        budget,
        accommodationType,
        amenities,
        maxResults
      });

      // Filter and sort results
      const filteredAccommodations = this.filterAccommodations(accommodations, {
        budget,
        accommodationType,
        amenities
      });

      const sortedAccommodations = this.sortAccommodations(filteredAccommodations, budget);

      const result = {
        success: true,
        accommodations: sortedAccommodations.slice(0, maxResults),
        totalFound: sortedAccommodations.length,
        searchCriteria: {
          location,
          checkIn,
          checkOut,
          guests,
          budget,
          accommodationType,
          amenities,
          duration
        },
        recommendations: this.generateAccommodationRecommendations(sortedAccommodations, parameters),
        priceRanges: this.calculatePriceRanges(sortedAccommodations),
        metadata: {
          searchedAt: new Date().toISOString(),
          source: 'Accommodation Search API'
        }
      };

      const duration_ms = Date.now() - startTime;
      logger.logToolExecution(this.name, sessionId, parameters, result, duration_ms);

      return result;

    } catch (error) {
      const duration_ms = Date.now() - startTime;
      logger.error('Accommodation search tool failed', {
        sessionId,
        toolName: this.name,
        error: error.message,
        duration: duration_ms
      });

      // Return mock data if search fails
      return this.getMockAccommodationData(parameters);
    }
  }

  /**
   * Search accommodations (mock implementation)
   * @param {Object} searchParams - Search parameters
   * @returns {Promise<Array>} Accommodation results
   */
  async searchAccommodations(searchParams) {
    // In production, this would call external accommodation APIs
    // For now, return mock data based on location
    
    const mockAccommodations = this.getMockAccommodationsForLocation(searchParams.location);
    
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    return mockAccommodations;
  }

  /**
   * Get mock accommodations for a specific location
   * @param {string} location - Location name
   * @returns {Array} Mock accommodations
   */
  getMockAccommodationsForLocation(location) {
    const baseAccommodations = [
      {
        id: 'acc_001',
        name: 'Seaside Luxury Resort',
        type: 'resort',
        rating: 4.8,
        reviewCount: 1250,
        pricePerNight: 12000,
        currency: 'INR',
        distanceFromBeach: 0.2,
        amenities: ['pool', 'spa', 'beach_access', 'restaurant', 'wifi', 'parking', 'gym', 'room_service'],
        images: ['resort1.jpg', 'resort2.jpg'],
        description: 'Luxury beachfront resort with world-class amenities and stunning ocean views.',
        address: 'Beachfront Road, Near Blue Flag Beach',
        coordinates: { lat: 20.0, lng: 75.0 },
        cancellationPolicy: 'Free cancellation up to 24 hours before check-in',
        checkInTime: '15:00',
        checkOutTime: '11:00',
        roomTypes: [
          { type: 'Deluxe Ocean View', price: 12000, capacity: 2 },
          { type: 'Premium Suite', price: 18000, capacity: 4 },
          { type: 'Presidential Villa', price: 35000, capacity: 6 }
        ]
      },
      {
        id: 'acc_002',
        name: 'Beach View Hotel',
        type: 'hotel',
        rating: 4.2,
        reviewCount: 890,
        pricePerNight: 6500,
        currency: 'INR',
        distanceFromBeach: 0.5,
        amenities: ['restaurant', 'wifi', 'parking', 'room_service', 'laundry'],
        images: ['hotel1.jpg', 'hotel2.jpg'],
        description: 'Comfortable hotel with modern amenities and easy beach access.',
        address: 'Main Beach Road, 500m from beach',
        coordinates: { lat: 20.01, lng: 75.01 },
        cancellationPolicy: 'Free cancellation up to 48 hours before check-in',
        checkInTime: '14:00',
        checkOutTime: '12:00',
        roomTypes: [
          { type: 'Standard Room', price: 6500, capacity: 2 },
          { type: 'Family Room', price: 9500, capacity: 4 }
        ]
      },
      {
        id: 'acc_003',
        name: 'Coastal Guesthouse',
        type: 'guesthouse',
        rating: 4.0,
        reviewCount: 320,
        pricePerNight: 2800,
        currency: 'INR',
        distanceFromBeach: 1.0,
        amenities: ['wifi', 'parking', 'breakfast', 'laundry'],
        images: ['guesthouse1.jpg'],
        description: 'Cozy guesthouse with personalized service and local charm.',
        address: 'Village Road, 1km from beach',
        coordinates: { lat: 20.02, lng: 75.02 },
        cancellationPolicy: 'Free cancellation up to 72 hours before check-in',
        checkInTime: '13:00',
        checkOutTime: '11:00',
        roomTypes: [
          { type: 'Standard Room', price: 2800, capacity: 2 },
          { type: 'Deluxe Room', price: 3500, capacity: 3 }
        ]
      },
      {
        id: 'acc_004',
        name: 'Traditional Homestay',
        type: 'homestay',
        rating: 4.5,
        reviewCount: 180,
        pricePerNight: 2200,
        currency: 'INR',
        distanceFromBeach: 1.5,
        amenities: ['wifi', 'home_cooked_meals', 'cultural_experience', 'parking'],
        images: ['homestay1.jpg'],
        description: 'Authentic homestay experience with local family and traditional cuisine.',
        address: 'Traditional Village, 1.5km from beach',
        coordinates: { lat: 20.03, lng: 75.03 },
        cancellationPolicy: 'Moderate cancellation policy',
        checkInTime: '12:00',
        checkOutTime: '10:00',
        roomTypes: [
          { type: 'Traditional Room', price: 2200, capacity: 2 },
          { type: 'Family Suite', price: 3200, capacity: 4 }
        ]
      },
      {
        id: 'acc_005',
        name: 'Beach Camping Resort',
        type: 'camping',
        rating: 3.8,
        reviewCount: 95,
        pricePerNight: 1500,
        currency: 'INR',
        distanceFromBeach: 0.1,
        amenities: ['beach_access', 'campfire', 'shared_bathrooms', 'restaurant'],
        images: ['camping1.jpg'],
        description: 'Unique beach camping experience with tents right on the shore.',
        address: 'Beach Camping Ground, Direct Beach Access',
        coordinates: { lat: 19.99, lng: 74.99 },
        cancellationPolicy: 'Strict cancellation policy',
        checkInTime: '16:00',
        checkOutTime: '10:00',
        roomTypes: [
          { type: 'Beach Tent', price: 1500, capacity: 2 },
          { type: 'Family Tent', price: 2200, capacity: 4 }
        ]
      }
    ];

    // Customize based on location
    return baseAccommodations.map(acc => ({
      ...acc,
      location: location,
      localAttractions: this.getLocalAttractions(location),
      weatherInfo: `Check weather for ${location}`,
      bookingUrl: `https://booking.example.com/${acc.id}`,
      contactInfo: {
        phone: '+91-9876543210',
        email: `info@${acc.id}.com`
      }
    }));
  }

  /**
   * Filter accommodations based on criteria
   * @param {Array} accommodations - All accommodations
   * @param {Object} filters - Filter criteria
   * @returns {Array} Filtered accommodations
   */
  filterAccommodations(accommodations, filters) {
    return accommodations.filter(acc => {
      // Budget filter
      if (filters.budget) {
        const budgetRanges = {
          budget: { min: 0, max: 4000 },
          moderate: { min: 3000, max: 15000 },
          luxury: { min: 10000, max: 100000 }
        };

        const range = budgetRanges[filters.budget];
        if (acc.pricePerNight < range.min || acc.pricePerNight > range.max) {
          return false;
        }
      }

      // Accommodation type filter
      if (filters.accommodationType && filters.accommodationType !== 'all') {
        if (acc.type !== filters.accommodationType) {
          return false;
        }
      }

      // Amenities filter
      if (filters.amenities && filters.amenities.length > 0) {
        const hasRequiredAmenities = filters.amenities.every(amenity =>
          acc.amenities.includes(amenity)
        );
        if (!hasRequiredAmenities) {
          return false;
        }
      }

      return true;
    });
  }

  /**
   * Sort accommodations based on criteria
   * @param {Array} accommodations - Accommodations to sort
   * @param {string} budget - Budget category for sorting preference
   * @returns {Array} Sorted accommodations
   */
  sortAccommodations(accommodations, budget) {
    return accommodations.sort((a, b) => {
      // Primary sort: rating (descending)
      if (Math.abs(a.rating - b.rating) > 0.1) {
        return b.rating - a.rating;
      }

      // Secondary sort: price based on budget preference
      if (budget === 'budget') {
        return a.pricePerNight - b.pricePerNight; // Cheapest first
      } else if (budget === 'luxury') {
        return b.pricePerNight - a.pricePerNight; // Most expensive first
      } else {
        // Moderate: balance of price and rating
        const aScore = a.rating * 1000 - a.pricePerNight * 0.1;
        const bScore = b.rating * 1000 - b.pricePerNight * 0.1;
        return bScore - aScore;
      }
    });
  }

  /**
   * Generate accommodation recommendations
   * @param {Array} accommodations - Available accommodations
   * @param {Object} parameters - Search parameters
   * @returns {Object} Recommendations
   */
  generateAccommodationRecommendations(accommodations, parameters) {
    const recommendations = {
      bestValue: null,
      luxury: null,
      budget: null,
      familyFriendly: null,
      romantic: null,
      beachfront: null
    };

    if (accommodations.length === 0) return recommendations;

    // Best value (highest rating per price ratio)
    const valueScored = accommodations.map(acc => ({
      ...acc,
      valueScore: (acc.rating * 100) / (acc.pricePerNight / 1000)
    }));
    recommendations.bestValue = valueScored.sort((a, b) => b.valueScore - a.valueScore)[0];

    // Luxury (highest price + rating)
    recommendations.luxury = accommodations
      .filter(acc => acc.type === 'resort' || acc.pricePerNight > 10000)
      .sort((a, b) => b.rating - a.rating)[0];

    // Budget (lowest price with decent rating)
    recommendations.budget = accommodations
      .filter(acc => acc.rating >= 3.5)
      .sort((a, b) => a.pricePerNight - b.pricePerNight)[0];

    // Family friendly (amenities + space)
    recommendations.familyFriendly = accommodations
      .filter(acc =>
        acc.amenities.includes('pool') ||
        acc.amenities.includes('restaurant') ||
        acc.roomTypes.some(room => room.capacity >= 4)
      )
      .sort((a, b) => b.rating - a.rating)[0];

    // Romantic (luxury + privacy)
    recommendations.romantic = accommodations
      .filter(acc =>
        acc.type === 'resort' ||
        acc.amenities.includes('spa') ||
        acc.amenities.includes('beach_access')
      )
      .sort((a, b) => b.rating - a.rating)[0];

    // Beachfront (closest to beach)
    recommendations.beachfront = accommodations
      .sort((a, b) => a.distanceFromBeach - b.distanceFromBeach)[0];

    return recommendations;
  }

  /**
   * Calculate price ranges for accommodations
   * @param {Array} accommodations - Accommodations list
   * @returns {Object} Price range information
   */
  calculatePriceRanges(accommodations) {
    if (accommodations.length === 0) {
      return { min: 0, max: 0, average: 0, median: 0 };
    }

    const prices = accommodations.map(acc => acc.pricePerNight).sort((a, b) => a - b);

    return {
      min: prices[0],
      max: prices[prices.length - 1],
      average: Math.round(prices.reduce((sum, price) => sum + price, 0) / prices.length),
      median: prices[Math.floor(prices.length / 2)],
      currency: 'INR'
    };
  }

  /**
   * Get local attractions for a location
   * @param {string} location - Location name
   * @returns {Array} Local attractions
   */
  getLocalAttractions(location) {
    const attractions = [
      'Blue Flag Beach',
      'Local Temple',
      'Lighthouse',
      'Fish Market',
      'Sunset Point',
      'Water Sports Center',
      'Local Museum',
      'Traditional Village'
    ];

    return attractions.slice(0, 4); // Return top 4 attractions
  }

  /**
   * Get mock accommodation data when search fails
   * @param {Object} parameters - Original parameters
   * @returns {Object} Mock accommodation data
   */
  getMockAccommodationData(parameters) {
    const mockAccommodations = this.getMockAccommodationsForLocation(parameters.location || 'Beach Location');

    return {
      success: true,
      accommodations: mockAccommodations.slice(0, parameters.maxResults || 10),
      totalFound: mockAccommodations.length,
      searchCriteria: parameters,
      recommendations: this.generateAccommodationRecommendations(mockAccommodations, parameters),
      priceRanges: this.calculatePriceRanges(mockAccommodations),
      metadata: {
        searchedAt: new Date().toISOString(),
        source: 'Mock Accommodation Data (API unavailable)'
      }
    };
  }
}

module.exports = AccommodationSearchTool;
