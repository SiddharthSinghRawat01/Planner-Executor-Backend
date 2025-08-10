const { TOOL_NAMES } = require('../utils/constants');
const logger = require('../config/logger');

/**
 * Budget Calculation Tool - Calculates comprehensive trip budgets
 */
class BudgetCalculationTool {
  constructor() {
    this.name = TOOL_NAMES.BUDGET_CALCULATION;
    this.description = 'Calculate detailed budget breakdown for beach trips including accommodation, activities, food, and transportation';
    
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
              description: 'Trip context including duration, travelers, dates'
            },
            accommodations: {
              type: 'array',
              items: { type: 'object' },
              description: 'Selected accommodations with pricing'
            },
            activities: {
              type: 'array',
              items: { type: 'object' },
              description: 'Selected activities with costs'
            },
            preferences: {
              type: 'object',
              description: 'User preferences including budget category'
            },
            location: {
              type: 'string',
              description: 'Trip location for regional cost adjustments'
            },
            includeExtras: {
              type: 'boolean',
              description: 'Include miscellaneous expenses and contingency (default: true)'
            }
          },
          required: ['tripContext']
        }
      }
    };
  }

  /**
   * Execute budget calculation
   * @param {Object} parameters - Tool parameters
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Budget calculation results
   */
  async execute(parameters = {}, sessionId) {
    const startTime = Date.now();
    
    try {
      logger.info('Executing budget calculation', { 
        sessionId, 
        parameters: { 
          ...parameters, 
          accommodations: parameters.accommodations?.length,
          activities: parameters.activities?.length 
        },
        toolName: this.name 
      });

      const {
        tripContext,
        accommodations = [],
        activities = [],
        preferences = {},
        location = 'India',
        includeExtras = true
      } = parameters;

      const duration = tripContext.duration || 3;
      const travelers = tripContext.travelers || 2;
      const budgetCategory = preferences.budget || 'moderate';

      // Calculate accommodation costs
      const accommodationCosts = this.calculateAccommodationCosts(accommodations, duration, travelers);
      
      // Calculate activity costs
      const activityCosts = this.calculateActivityCosts(activities, travelers, budgetCategory);
      
      // Calculate food costs
      const foodCosts = this.calculateFoodCosts(duration, travelers, budgetCategory, location);
      
      // Calculate transportation costs
      const transportationCosts = this.calculateTransportationCosts(duration, travelers, location, budgetCategory);
      
      // Calculate miscellaneous costs
      const miscellaneousCosts = includeExtras ? 
        this.calculateMiscellaneousCosts(duration, travelers, budgetCategory) : 
        { total: 0, breakdown: {} };

      // Calculate totals
      const totalCosts = {
        accommodation: accommodationCosts.total,
        activities: activityCosts.total,
        food: foodCosts.total,
        transportation: transportationCosts.total,
        miscellaneous: miscellaneousCosts.total
      };

      const grandTotal = Object.values(totalCosts).reduce((sum, cost) => sum + cost, 0);
      
      // Generate budget analysis
      const budgetAnalysis = this.generateBudgetAnalysis(totalCosts, grandTotal, budgetCategory);
      
      // Generate cost-saving tips
      const costSavingTips = this.generateCostSavingTips(budgetCategory, totalCosts);
      
      // Generate budget alternatives
      const budgetAlternatives = this.generateBudgetAlternatives(parameters, totalCosts);

      const result = {
        success: true,
        budget: {
          total: grandTotal,
          perPerson: Math.round(grandTotal / travelers),
          perDay: Math.round(grandTotal / duration),
          currency: 'INR',
          breakdown: totalCosts,
          detailed: {
            accommodation: accommodationCosts,
            activities: activityCosts,
            food: foodCosts,
            transportation: transportationCosts,
            miscellaneous: miscellaneousCosts
          }
        },
        analysis: budgetAnalysis,
        alternatives: budgetAlternatives,
        costSavingTips: costSavingTips,
        budgetPlanning: this.generateBudgetPlanningTips(grandTotal, duration),
        metadata: {
          calculatedAt: new Date().toISOString(),
          source: 'Budget Calculation Engine',
          parameters: {
            duration,
            travelers,
            budgetCategory,
            location
          }
        }
      };

      const duration_ms = Date.now() - startTime;
      logger.logToolExecution(this.name, sessionId, parameters, result, duration_ms);

      return result;

    } catch (error) {
      const duration_ms = Date.now() - startTime;
      logger.error('Budget calculation tool failed', {
        sessionId,
        toolName: this.name,
        error: error.message,
        duration: duration_ms
      });

      return {
        success: false,
        error: error.message,
        budget: null
      };
    }
  }

  /**
   * Calculate accommodation costs
   * @param {Array} accommodations - Selected accommodations
   * @param {number} duration - Trip duration
   * @param {number} travelers - Number of travelers
   * @returns {Object} Accommodation cost breakdown
   */
  calculateAccommodationCosts(accommodations, duration, travelers) {
    if (accommodations.length === 0) {
      return {
        total: 0,
        breakdown: {},
        notes: ['No accommodations selected']
      };
    }

    const primaryAccommodation = accommodations[0];
    const roomsNeeded = Math.ceil(travelers / 2); // Assuming 2 people per room
    const nightsNeeded = duration;
    
    const baseTotal = primaryAccommodation.pricePerNight * nightsNeeded * roomsNeeded;
    
    // Add taxes and fees (typically 12-18% in India)
    const taxRate = 0.15;
    const taxes = baseTotal * taxRate;
    
    const total = baseTotal + taxes;

    return {
      total: Math.round(total),
      breakdown: {
        baseRate: Math.round(baseTotal),
        taxes: Math.round(taxes),
        nights: nightsNeeded,
        rooms: roomsNeeded,
        pricePerNight: primaryAccommodation.pricePerNight
      },
      accommodation: {
        name: primaryAccommodation.name,
        type: primaryAccommodation.type,
        rating: primaryAccommodation.rating
      },
      notes: [
        `${nightsNeeded} nights × ${roomsNeeded} rooms`,
        `Includes ${Math.round(taxRate * 100)}% taxes and fees`
      ]
    };
  }

  /**
   * Calculate activity costs
   * @param {Array} activities - Selected activities
   * @param {number} travelers - Number of travelers
   * @param {string} budgetCategory - Budget category
   * @returns {Object} Activity cost breakdown
   */
  calculateActivityCosts(activities, travelers, budgetCategory) {
    if (activities.length === 0) {
      return {
        total: 0,
        breakdown: {},
        notes: ['No activities selected']
      };
    }

    const activityBreakdown = {};
    let total = 0;

    activities.forEach(activity => {
      const costPerPerson = activity.cost?.[budgetCategory] || activity.cost?.moderate || 1000;
      const activityTotal = costPerPerson * travelers;
      
      activityBreakdown[activity.name] = {
        costPerPerson: costPerPerson,
        totalCost: activityTotal,
        category: activity.category,
        duration: activity.duration
      };
      
      total += activityTotal;
    });

    return {
      total: Math.round(total),
      breakdown: activityBreakdown,
      averagePerActivity: Math.round(total / activities.length),
      notes: [
        `${activities.length} activities selected`,
        `Costs vary by season and availability`
      ]
    };
  }

  /**
   * Calculate food costs
   * @param {number} duration - Trip duration
   * @param {number} travelers - Number of travelers
   * @param {string} budgetCategory - Budget category
   * @param {string} location - Trip location
   * @returns {Object} Food cost breakdown
   */
  calculateFoodCosts(duration, travelers, budgetCategory, location) {
    // Daily food costs per person based on budget category
    const dailyFoodCosts = {
      budget: {
        breakfast: 200,
        lunch: 400,
        dinner: 600,
        snacks: 200
      },
      moderate: {
        breakfast: 400,
        lunch: 800,
        dinner: 1200,
        snacks: 400
      },
      luxury: {
        breakfast: 800,
        lunch: 1500,
        dinner: 2500,
        snacks: 700
      }
    };

    const dailyCosts = dailyFoodCosts[budgetCategory];
    const dailyTotal = Object.values(dailyCosts).reduce((sum, cost) => sum + cost, 0);
    const total = dailyTotal * duration * travelers;

    return {
      total: Math.round(total),
      breakdown: {
        dailyPerPerson: dailyTotal,
        totalDays: duration,
        travelers: travelers,
        mealBreakdown: {
          breakfast: dailyCosts.breakfast * duration * travelers,
          lunch: dailyCosts.lunch * duration * travelers,
          dinner: dailyCosts.dinner * duration * travelers,
          snacks: dailyCosts.snacks * duration * travelers
        }
      },
      recommendations: this.getFoodRecommendations(budgetCategory, location),
      notes: [
        `Based on ${budgetCategory} dining preferences`,
        'Costs may vary by restaurant choice and location'
      ]
    };
  }

  /**
   * Calculate transportation costs
   * @param {number} duration - Trip duration
   * @param {number} travelers - Number of travelers
   * @param {string} location - Trip location
   * @param {string} budgetCategory - Budget category
   * @returns {Object} Transportation cost breakdown
   */
  calculateTransportationCosts(duration, travelers, location, budgetCategory) {
    // Base transportation costs
    const transportationRates = {
      budget: {
        airportTransfer: 500,
        localTransportPerDay: 300,
        intercityTravel: 800
      },
      moderate: {
        airportTransfer: 800,
        localTransportPerDay: 500,
        intercityTravel: 1200
      },
      luxury: {
        airportTransfer: 1500,
        localTransportPerDay: 1000,
        intercityTravel: 2000
      }
    };

    const rates = transportationRates[budgetCategory];
    
    const airportTransfers = rates.airportTransfer * 2; // To and from airport
    const localTransport = rates.localTransportPerDay * duration;
    const intercityTravel = duration > 3 ? rates.intercityTravel : 0;
    
    const total = (airportTransfers + localTransport + intercityTravel) * Math.ceil(travelers / 2);

    return {
      total: Math.round(total),
      breakdown: {
        airportTransfers: Math.round(airportTransfers * Math.ceil(travelers / 2)),
        localTransport: Math.round(localTransport * Math.ceil(travelers / 2)),
        intercityTravel: Math.round(intercityTravel * Math.ceil(travelers / 2))
      },
      transportModes: this.getTransportModes(budgetCategory),
      notes: [
        'Costs calculated for shared transportation',
        'Private transport will cost more'
      ]
    };
  }

  /**
   * Calculate miscellaneous costs
   * @param {number} duration - Trip duration
   * @param {number} travelers - Number of travelers
   * @param {string} budgetCategory - Budget category
   * @returns {Object} Miscellaneous cost breakdown
   */
  calculateMiscellaneousCosts(duration, travelers, budgetCategory) {
    const miscRates = {
      budget: {
        shopping: 1000,
        tips: 500,
        emergencyFund: 1000,
        communication: 200
      },
      moderate: {
        shopping: 2500,
        tips: 1000,
        emergencyFund: 2000,
        communication: 500
      },
      luxury: {
        shopping: 5000,
        tips: 2000,
        emergencyFund: 3000,
        communication: 1000
      }
    };

    const rates = miscRates[budgetCategory];
    const total = Object.values(rates).reduce((sum, cost) => sum + cost, 0) * travelers;

    return {
      total: Math.round(total),
      breakdown: {
        shopping: rates.shopping * travelers,
        tips: rates.tips * travelers,
        emergencyFund: rates.emergencyFund * travelers,
        communication: rates.communication * travelers
      },
      notes: [
        'Includes souvenirs, tips, and emergency fund',
        'Adjust based on personal spending habits'
      ]
    };
  }

  /**
   * Generate budget analysis
   * @param {Object} totalCosts - Total costs breakdown
   * @param {number} grandTotal - Grand total
   * @param {string} budgetCategory - Budget category
   * @returns {Object} Budget analysis
   */
  generateBudgetAnalysis(totalCosts, grandTotal, budgetCategory) {
    const percentages = {};
    Object.keys(totalCosts).forEach(category => {
      percentages[category] = Math.round((totalCosts[category] / grandTotal) * 100);
    });

    // Budget category ranges (per person for 3 days)
    const budgetRanges = {
      budget: { min: 8000, max: 15000 },
      moderate: { min: 15000, max: 30000 },
      luxury: { min: 30000, max: 60000 }
    };

    const currentRange = budgetRanges[budgetCategory];
    const isWithinRange = grandTotal >= currentRange.min && grandTotal <= currentRange.max;

    return {
      percentageBreakdown: percentages,
      budgetCategory: budgetCategory,
      isWithinRange: isWithinRange,
      budgetRange: currentRange,
      largestExpense: Object.keys(totalCosts).reduce((a, b) => 
        totalCosts[a] > totalCosts[b] ? a : b
      ),
      recommendations: this.getBudgetAnalysisRecommendations(percentages, isWithinRange)
    };
  }

  /**
   * Generate budget alternatives
   * @param {Object} parameters - Original parameters
   * @param {Object} totalCosts - Current total costs
   * @returns {Object} Budget alternatives
   */
  generateBudgetAlternatives(parameters, totalCosts) {
    const alternatives = {};
    
    // Budget version
    if (parameters.preferences?.budget !== 'budget') {
      alternatives.budget = {
        estimatedTotal: Math.round(Object.values(totalCosts).reduce((sum, cost) => sum + cost, 0) * 0.6),
        changes: [
          'Choose budget accommodations',
          'Reduce premium activities',
          'Eat at local restaurants',
          'Use public transportation'
        ]
      };
    }

    // Luxury version
    if (parameters.preferences?.budget !== 'luxury') {
      alternatives.luxury = {
        estimatedTotal: Math.round(Object.values(totalCosts).reduce((sum, cost) => sum + cost, 0) * 1.8),
        changes: [
          'Upgrade to luxury resorts',
          'Add premium experiences',
          'Fine dining restaurants',
          'Private transportation'
        ]
      };
    }

    return alternatives;
  }

  /**
   * Generate cost-saving tips
   * @param {string} budgetCategory - Budget category
   * @param {Object} totalCosts - Total costs
   * @returns {Array} Cost-saving tips
   */
  generateCostSavingTips(budgetCategory, totalCosts) {
    const tips = [
      'Book accommodations well in advance for better rates',
      'Travel during off-peak seasons for lower prices',
      'Look for package deals combining accommodation and activities',
      'Use local public transportation when possible',
      'Eat at local restaurants for authentic and affordable meals'
    ];

    // Add category-specific tips
    if (totalCosts.accommodation > totalCosts.food) {
      tips.push('Consider guesthouses or homestays for lower accommodation costs');
    }

    if (totalCosts.activities > totalCosts.accommodation) {
      tips.push('Look for free or low-cost activities like beach walks and sunset viewing');
    }

    return tips;
  }

  /**
   * Generate budget planning tips
   * @param {number} grandTotal - Total budget
   * @param {number} duration - Trip duration
   * @returns {Array} Budget planning tips
   */
  generateBudgetPlanningTips(grandTotal, duration) {
    return [
      `Budget approximately ₹${Math.round(grandTotal * 1.1)} including 10% contingency`,
      'Carry a mix of cash and cards for different payment scenarios',
      'Keep emergency funds separate from daily spending money',
      'Track expenses daily to stay within budget',
      'Consider travel insurance for unexpected costs'
    ];
  }

  /**
   * Get food recommendations based on budget
   * @param {string} budgetCategory - Budget category
   * @param {string} location - Location
   * @returns {Array} Food recommendations
   */
  getFoodRecommendations(budgetCategory, location) {
    const recommendations = {
      budget: [
        'Local street food and small restaurants',
        'Hotel breakfast if included',
        'Fresh seafood from beach vendors'
      ],
      moderate: [
        'Mix of local restaurants and hotel dining',
        'Try regional specialties',
        'Beachside cafes for lunch'
      ],
      luxury: [
        'Fine dining restaurants',
        'Resort restaurants with sea views',
        'Private dining experiences'
      ]
    };

    return recommendations[budgetCategory] || recommendations.moderate;
  }

  /**
   * Get transport modes based on budget
   * @param {string} budgetCategory - Budget category
   * @returns {Array} Transport modes
   */
  getTransportModes(budgetCategory) {
    const modes = {
      budget: ['Public buses', 'Shared auto-rickshaws', 'Local trains'],
      moderate: ['Private taxis', 'App-based cabs', 'Rental scooters'],
      luxury: ['Private cars with driver', 'Premium cabs', 'Helicopter transfers']
    };

    return modes[budgetCategory] || modes.moderate;
  }

  /**
   * Get budget analysis recommendations
   * @param {Object} percentages - Percentage breakdown
   * @param {boolean} isWithinRange - Whether budget is within range
   * @returns {Array} Recommendations
   */
  getBudgetAnalysisRecommendations(percentages, isWithinRange) {
    const recommendations = [];

    if (!isWithinRange) {
      recommendations.push('Consider adjusting your budget category or trip duration');
    }

    if (percentages.accommodation > 50) {
      recommendations.push('Accommodation costs are high - consider alternative options');
    }

    if (percentages.activities > 40) {
      recommendations.push('Activity costs are significant - prioritize must-do experiences');
    }

    if (percentages.food > 30) {
      recommendations.push('Food costs are high - mix dining options for better value');
    }

    return recommendations;
  }
}

module.exports = BudgetCalculationTool;
