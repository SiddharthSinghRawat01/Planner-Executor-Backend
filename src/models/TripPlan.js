const { v4: uuidv4 } = require('uuid');

/**
 * TripPlan model represents a complete travel itinerary
 */
class TripPlan {
  constructor(sessionId, tripContext) {
    this.id = uuidv4();
    this.sessionId = sessionId;
    this.createdAt = new Date().toISOString();
    this.updatedAt = new Date().toISOString();
    
    // Trip basic information
    this.title = '';
    this.description = '';
    this.destination = tripContext.destination || '';
    this.duration = tripContext.duration || 0;
    this.startDate = tripContext.startDate || null;
    this.endDate = tripContext.endDate || null;
    this.travelers = tripContext.travelers || 1;
    
    // Itinerary structure
    this.days = [];
    this.accommodations = [];
    this.transportation = [];
    this.activities = [];
    
    // Budget information
    this.budget = {
      total: 0,
      breakdown: {
        accommodation: 0,
        transportation: 0,
        activities: 0,
        food: 0,
        miscellaneous: 0
      },
      currency: 'INR'
    };
    
    // Recommendations
    this.recommendations = {
      bestTimeToVisit: '',
      packingList: [],
      localTips: [],
      emergencyContacts: []
    };
    
    // Metadata
    this.preferences = tripContext.preferences || {};
    this.status = 'draft'; // draft, finalized, booked
    this.version = 1;
  }

  /**
   * Add a day to the itinerary
   * @param {number} dayNumber - Day number (1-based)
   * @param {string} location - Primary location for the day
   * @param {Array} activities - List of activities
   * @param {Object} accommodation - Accommodation details
   * @returns {string} Day ID
   */
  addDay(dayNumber, location, activities = [], accommodation = null) {
    const day = {
      id: uuidv4(),
      dayNumber,
      date: this.calculateDate(dayNumber),
      location,
      activities: activities.map(activity => ({
        id: uuidv4(),
        ...activity,
        timeSlot: activity.timeSlot || 'flexible'
      })),
      accommodation,
      meals: [],
      transportation: [],
      notes: '',
      estimatedCost: 0
    };
    
    this.days.push(day);
    this.days.sort((a, b) => a.dayNumber - b.dayNumber);
    this.updatedAt = new Date().toISOString();
    
    return day.id;
  }

  /**
   * Calculate date for a specific day
   * @param {number} dayNumber - Day number
   * @returns {string} ISO date string
   */
  calculateDate(dayNumber) {
    if (!this.startDate) return null;
    
    const startDate = new Date(this.startDate);
    const targetDate = new Date(startDate);
    targetDate.setDate(startDate.getDate() + dayNumber - 1);
    
    return targetDate.toISOString().split('T')[0];
  }

  /**
   * Add accommodation to the trip
   * @param {Object} accommodation - Accommodation details
   * @returns {string} Accommodation ID
   */
  addAccommodation(accommodation) {
    const acc = {
      id: uuidv4(),
      ...accommodation,
      addedAt: new Date().toISOString()
    };
    
    this.accommodations.push(acc);
    this.updatedAt = new Date().toISOString();
    
    return acc.id;
  }

  /**
   * Add activity to the trip
   * @param {Object} activity - Activity details
   * @returns {string} Activity ID
   */
  addActivity(activity) {
    const act = {
      id: uuidv4(),
      ...activity,
      addedAt: new Date().toISOString()
    };
    
    this.activities.push(act);
    this.updatedAt = new Date().toISOString();
    
    return act.id;
  }

  /**
   * Update budget breakdown
   * @param {Object} budgetData - Budget breakdown
   */
  updateBudget(budgetData) {
    this.budget = {
      ...this.budget,
      ...budgetData,
      total: Object.values(budgetData.breakdown || this.budget.breakdown)
        .reduce((sum, amount) => sum + amount, 0)
    };
    
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Add recommendation
   * @param {string} category - Recommendation category
   * @param {string|Object} recommendation - Recommendation content
   */
  addRecommendation(category, recommendation) {
    if (!this.recommendations[category]) {
      this.recommendations[category] = [];
    }
    
    if (Array.isArray(this.recommendations[category])) {
      this.recommendations[category].push(recommendation);
    } else {
      this.recommendations[category] = recommendation;
    }
    
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Generate trip summary
   * @returns {Object} Trip summary
   */
  getSummary() {
    return {
      id: this.id,
      title: this.title,
      destination: this.destination,
      duration: this.duration,
      startDate: this.startDate,
      endDate: this.endDate,
      travelers: this.travelers,
      totalBudget: this.budget.total,
      currency: this.budget.currency,
      daysPlanned: this.days.length,
      accommodationsCount: this.accommodations.length,
      activitiesCount: this.activities.length,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  /**
   * Get detailed itinerary
   * @returns {Object} Detailed itinerary
   */
  getDetailedItinerary() {
    return {
      tripInfo: {
        title: this.title,
        description: this.description,
        destination: this.destination,
        duration: this.duration,
        startDate: this.startDate,
        endDate: this.endDate,
        travelers: this.travelers
      },
      itinerary: this.days.map(day => ({
        dayNumber: day.dayNumber,
        date: day.date,
        location: day.location,
        activities: day.activities,
        accommodation: day.accommodation,
        meals: day.meals,
        transportation: day.transportation,
        notes: day.notes,
        estimatedCost: day.estimatedCost
      })),
      budget: this.budget,
      accommodations: this.accommodations,
      recommendations: this.recommendations,
      metadata: {
        preferences: this.preferences,
        status: this.status,
        version: this.version,
        createdAt: this.createdAt,
        updatedAt: this.updatedAt
      }
    };
  }

  /**
   * Validate trip plan completeness
   * @returns {Object} Validation result
   */
  validate() {
    const errors = [];
    const warnings = [];
    
    // Required fields validation
    if (!this.destination) errors.push('Destination is required');
    if (!this.startDate) errors.push('Start date is required');
    if (!this.duration || this.duration <= 0) errors.push('Valid duration is required');
    
    // Itinerary validation
    if (this.days.length === 0) {
      warnings.push('No days planned in itinerary');
    } else {
      // Check for missing days
      const dayNumbers = this.days.map(d => d.dayNumber).sort((a, b) => a - b);
      for (let i = 1; i <= this.duration; i++) {
        if (!dayNumbers.includes(i)) {
          warnings.push(`Day ${i} is missing from itinerary`);
        }
      }
    }
    
    // Budget validation
    if (this.budget.total <= 0) {
      warnings.push('No budget information available');
    }
    
    // Accommodation validation
    if (this.accommodations.length === 0) {
      warnings.push('No accommodations planned');
    }
    
    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      completeness: this.calculateCompleteness()
    };
  }

  /**
   * Calculate plan completeness percentage
   * @returns {number} Completeness percentage (0-100)
   */
  calculateCompleteness() {
    let score = 0;
    const maxScore = 10;
    
    // Basic information (3 points)
    if (this.destination) score += 1;
    if (this.startDate && this.endDate) score += 1;
    if (this.title && this.description) score += 1;
    
    // Itinerary (3 points)
    if (this.days.length > 0) score += 1;
    if (this.days.length === this.duration) score += 1;
    if (this.days.some(d => d.activities.length > 0)) score += 1;
    
    // Accommodations (2 points)
    if (this.accommodations.length > 0) score += 1;
    if (this.accommodations.length >= Math.ceil(this.duration / 2)) score += 1;
    
    // Budget (1 point)
    if (this.budget.total > 0) score += 1;
    
    // Recommendations (1 point)
    if (Object.values(this.recommendations).some(r => 
      Array.isArray(r) ? r.length > 0 : !!r)) score += 1;
    
    return Math.round((score / maxScore) * 100);
  }

  /**
   * Export trip plan to different formats
   * @param {string} format - Export format (json, pdf, html)
   * @returns {Object} Export data
   */
  export(format = 'json') {
    const data = this.getDetailedItinerary();
    
    switch (format) {
      case 'json':
        return {
          format: 'json',
          data: JSON.stringify(data, null, 2),
          filename: `trip-plan-${this.id}.json`
        };
      
      case 'summary':
        return {
          format: 'summary',
          data: this.getSummary(),
          filename: `trip-summary-${this.id}.json`
        };
      
      default:
        throw new Error(`Unsupported export format: ${format}`);
    }
  }

  /**
   * Clone trip plan for modifications
   * @returns {TripPlan} Cloned trip plan
   */
  clone() {
    const cloned = new TripPlan(this.sessionId, {
      destination: this.destination,
      duration: this.duration,
      startDate: this.startDate,
      endDate: this.endDate,
      travelers: this.travelers,
      preferences: { ...this.preferences }
    });
    
    // Copy all data
    cloned.title = this.title + ' (Copy)';
    cloned.description = this.description;
    cloned.days = JSON.parse(JSON.stringify(this.days));
    cloned.accommodations = JSON.parse(JSON.stringify(this.accommodations));
    cloned.activities = JSON.parse(JSON.stringify(this.activities));
    cloned.budget = JSON.parse(JSON.stringify(this.budget));
    cloned.recommendations = JSON.parse(JSON.stringify(this.recommendations));
    cloned.version = 1;
    
    return cloned;
  }
}

module.exports = TripPlan;
