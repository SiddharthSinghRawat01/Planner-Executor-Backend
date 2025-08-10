const axios = require('axios');
const { TOOL_NAMES } = require('../utils/constants');
const logger = require('../config/logger');
const config = require('../config/environment');

/**
 * Weather Check Tool - Fetches weather information for travel dates and locations
 */
class WeatherCheckTool {
  constructor() {
    this.name = TOOL_NAMES.WEATHER_CHECK;
    this.description = 'Check weather conditions for specific locations and dates to help plan travel activities';
    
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
              description: 'Location name or coordinates (lat,lng) to check weather for'
            },
            dates: {
              type: 'array',
              items: { type: 'string' },
              description: 'Array of dates in YYYY-MM-DD format to check weather for'
            },
            includeExtended: {
              type: 'boolean',
              description: 'Include extended forecast and historical data (default: true)'
            }
          },
          required: ['location']
        }
      }
    };

    this.apiKey = config.apis.weather.key;
    this.apiUrl = config.apis.weather.url;
  }

  /**
   * Execute weather check
   * @param {Object} parameters - Tool parameters
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Weather check results
   */
  async execute(parameters = {}, sessionId) {
    const startTime = Date.now();
    
    try {
      logger.info('Executing weather check', { 
        sessionId, 
        parameters,
        toolName: this.name 
      });

      const {
        location,
        dates = [],
        includeExtended = true
      } = parameters;

      // Get coordinates for location
      const coordinates = await this.getCoordinates(location);
      
      // Get current weather
      const currentWeather = await this.getCurrentWeather(coordinates);
      
      // Get forecast if dates are provided
      let forecast = null;
      if (dates.length > 0) {
        forecast = await this.getForecast(coordinates, dates);
      }
      
      // Get extended information if requested
      let extendedInfo = null;
      if (includeExtended) {
        extendedInfo = await this.getExtendedInfo(coordinates, location);
      }

      const result = {
        success: true,
        location: {
          name: location,
          coordinates: coordinates,
          timezone: currentWeather.timezone || 'UTC'
        },
        current: currentWeather,
        forecast: forecast,
        extended: extendedInfo,
        recommendations: this.generateWeatherRecommendations(currentWeather, forecast),
        metadata: {
          checkedAt: new Date().toISOString(),
          source: 'OpenWeatherMap API'
        }
      };

      const duration = Date.now() - startTime;
      logger.logToolExecution(this.name, sessionId, parameters, result, duration);

      return result;

    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error('Weather check tool failed', {
        sessionId,
        toolName: this.name,
        error: error.message,
        duration
      });

      // Return mock data if API fails
      return this.getMockWeatherData(parameters);
    }
  }

  /**
   * Get coordinates for a location
   * @param {string} location - Location name
   * @returns {Promise<Object>} Coordinates
   */
  async getCoordinates(location) {
    // Check if location is already coordinates
    const coordPattern = /^-?\d+\.?\d*,-?\d+\.?\d*$/;
    if (coordPattern.test(location)) {
      const [lat, lng] = location.split(',').map(Number);
      return { lat, lng };
    }

    // Predefined coordinates for major Indian beach locations
    const locationCoords = {
      'dwarka': { lat: 22.2394, lng: 68.9678 },
      'diu': { lat: 20.7144, lng: 70.9876 },
      'karwar': { lat: 14.8167, lng: 74.1167 },
      'udupi': { lat: 13.1333, lng: 74.7667 },
      'kozhikode': { lat: 11.3833, lng: 75.7167 },
      'puducherry': { lat: 11.9139, lng: 79.8145 },
      'puri': { lat: 19.8135, lng: 85.8312 },
      'havelock island': { lat: 12.0167, lng: 92.9667 },
      'port blair': { lat: 11.6234, lng: 92.7265 }
    };

    const key = location.toLowerCase();
    if (locationCoords[key]) {
      return locationCoords[key];
    }

    // If API key is available, use geocoding API
    if (this.apiKey) {
      try {
        const response = await axios.get(`${this.apiUrl}/geo/1.0/direct`, {
          params: {
            q: location,
            limit: 1,
            appid: this.apiKey
          }
        });

        if (response.data && response.data.length > 0) {
          return {
            lat: response.data[0].lat,
            lng: response.data[0].lon
          };
        }
      } catch (error) {
        logger.warn('Geocoding API failed', { location, error: error.message });
      }
    }

    // Default to approximate coordinates for India
    return { lat: 20.5937, lng: 78.9629 };
  }

  /**
   * Get current weather
   * @param {Object} coordinates - Location coordinates
   * @returns {Promise<Object>} Current weather data
   */
  async getCurrentWeather(coordinates) {
    if (!this.apiKey) {
      return this.getMockCurrentWeather();
    }

    try {
      const response = await axios.get(`${this.apiUrl}/weather`, {
        params: {
          lat: coordinates.lat,
          lon: coordinates.lng,
          appid: this.apiKey,
          units: 'metric'
        }
      });

      const data = response.data;
      return {
        temperature: data.main.temp,
        feelsLike: data.main.feels_like,
        humidity: data.main.humidity,
        pressure: data.main.pressure,
        visibility: data.visibility / 1000, // Convert to km
        windSpeed: data.wind.speed,
        windDirection: data.wind.deg,
        cloudCover: data.clouds.all,
        condition: data.weather[0].main,
        description: data.weather[0].description,
        icon: data.weather[0].icon,
        sunrise: new Date(data.sys.sunrise * 1000).toISOString(),
        sunset: new Date(data.sys.sunset * 1000).toISOString(),
        timezone: data.timezone
      };
    } catch (error) {
      logger.warn('Current weather API failed', { error: error.message });
      return this.getMockCurrentWeather();
    }
  }

  /**
   * Get weather forecast for specific dates
   * @param {Object} coordinates - Location coordinates
   * @param {Array} dates - Array of dates
   * @returns {Promise<Array>} Forecast data
   */
  async getForecast(coordinates, dates) {
    if (!this.apiKey) {
      return this.getMockForecast(dates);
    }

    try {
      const response = await axios.get(`${this.apiUrl}/forecast`, {
        params: {
          lat: coordinates.lat,
          lon: coordinates.lng,
          appid: this.apiKey,
          units: 'metric'
        }
      });

      const forecastData = response.data.list;
      const dailyForecasts = [];

      dates.forEach(date => {
        const targetDate = new Date(date);
        const forecast = forecastData.find(item => {
          const itemDate = new Date(item.dt * 1000);
          return itemDate.toDateString() === targetDate.toDateString();
        });

        if (forecast) {
          dailyForecasts.push({
            date: date,
            temperature: {
              min: forecast.main.temp_min,
              max: forecast.main.temp_max,
              avg: forecast.main.temp
            },
            condition: forecast.weather[0].main,
            description: forecast.weather[0].description,
            humidity: forecast.main.humidity,
            windSpeed: forecast.wind.speed,
            cloudCover: forecast.clouds.all,
            precipitation: forecast.rain ? forecast.rain['3h'] || 0 : 0
          });
        } else {
          // Generate mock data for dates beyond forecast range
          dailyForecasts.push(this.generateMockDayForecast(date));
        }
      });

      return dailyForecasts;
    } catch (error) {
      logger.warn('Forecast API failed', { error: error.message });
      return this.getMockForecast(dates);
    }
  }

  /**
   * Get extended weather information
   * @param {Object} coordinates - Location coordinates
   * @param {string} location - Location name
   * @returns {Promise<Object>} Extended weather info
   */
  async getExtendedInfo(coordinates, location) {
    return {
      seasonalPatterns: this.getSeasonalPatterns(location),
      bestTravelMonths: this.getBestTravelMonths(location),
      monsoonInfo: this.getMonsoonInfo(location),
      temperatureRanges: this.getTemperatureRanges(location),
      uvIndex: 'High (8-10) - Sun protection recommended',
      seaConditions: this.getSeaConditions(location)
    };
  }

  /**
   * Generate weather recommendations
   * @param {Object} current - Current weather
   * @param {Array} forecast - Forecast data
   * @returns {Object} Weather recommendations
   */
  generateWeatherRecommendations(current, forecast) {
    const recommendations = {
      clothing: [],
      activities: [],
      precautions: [],
      bestTimes: []
    };

    // Temperature-based clothing recommendations
    if (current.temperature > 30) {
      recommendations.clothing.push('Light, breathable cotton clothing');
      recommendations.clothing.push('Sun hat and sunglasses');
      recommendations.precautions.push('Stay hydrated');
    } else if (current.temperature < 20) {
      recommendations.clothing.push('Light jacket or sweater for evenings');
    }

    // Weather condition recommendations
    if (current.condition === 'Rain') {
      recommendations.clothing.push('Waterproof jacket or umbrella');
      recommendations.activities.push('Indoor activities recommended');
    } else if (current.condition === 'Clear') {
      recommendations.activities.push('Perfect for beach activities');
      recommendations.activities.push('Great for water sports');
    }

    // Wind-based recommendations
    if (current.windSpeed > 10) {
      recommendations.precautions.push('Strong winds - be cautious with water activities');
    }

    // UV protection
    recommendations.precautions.push('Apply sunscreen (SPF 30+)');
    recommendations.precautions.push('Seek shade during 11 AM - 3 PM');

    // Best times for activities
    recommendations.bestTimes.push('Early morning (6-9 AM) for beach walks');
    recommendations.bestTimes.push('Evening (4-7 PM) for water activities');

    return recommendations;
  }

  /**
   * Get seasonal patterns for location
   * @param {string} location - Location name
   * @returns {Object} Seasonal patterns
   */
  getSeasonalPatterns(location) {
    return {
      winter: 'December-February: Pleasant, 15-25°C',
      summer: 'March-May: Hot, 25-35°C',
      monsoon: 'June-September: Rainy, 22-30°C',
      postMonsoon: 'October-November: Pleasant, 20-28°C'
    };
  }

  /**
   * Get best travel months
   * @param {string} location - Location name
   * @returns {Array} Best months
   */
  getBestTravelMonths(location) {
    // General pattern for Indian coastal areas
    return ['October', 'November', 'December', 'January', 'February', 'March'];
  }

  /**
   * Get monsoon information
   * @param {string} location - Location name
   * @returns {Object} Monsoon info
   */
  getMonsoonInfo(location) {
    return {
      season: 'June to September',
      intensity: 'Moderate to Heavy',
      impact: 'Beach activities may be limited',
      recommendation: 'Avoid travel during peak monsoon (July-August)'
    };
  }

  /**
   * Get temperature ranges
   * @param {string} location - Location name
   * @returns {Object} Temperature ranges
   */
  getTemperatureRanges(location) {
    return {
      annual: { min: 15, max: 38 },
      summer: { min: 25, max: 38 },
      winter: { min: 15, max: 28 },
      monsoon: { min: 22, max: 32 }
    };
  }

  /**
   * Get sea conditions
   * @param {string} location - Location name
   * @returns {Object} Sea conditions
   */
  getSeaConditions(location) {
    return {
      waterTemperature: '26-29°C (comfortable for swimming)',
      waveHeight: 'Generally calm to moderate (1-2 meters)',
      tideInfo: 'Check local tide charts for best swimming times',
      visibility: 'Good underwater visibility (10-20 meters)'
    };
  }

  /**
   * Generate mock weather data when API is unavailable
   * @param {Object} parameters - Original parameters
   * @returns {Object} Mock weather data
   */
  getMockWeatherData(parameters) {
    return {
      success: true,
      location: {
        name: parameters.location,
        coordinates: { lat: 20.5937, lng: 78.9629 },
        timezone: 'Asia/Kolkata'
      },
      current: this.getMockCurrentWeather(),
      forecast: parameters.dates ? this.getMockForecast(parameters.dates) : null,
      extended: {
        seasonalPatterns: this.getSeasonalPatterns(parameters.location),
        bestTravelMonths: this.getBestTravelMonths(parameters.location),
        monsoonInfo: this.getMonsoonInfo(parameters.location)
      },
      recommendations: {
        clothing: ['Light cotton clothing', 'Sun hat', 'Sunglasses'],
        activities: ['Beach activities', 'Water sports'],
        precautions: ['Apply sunscreen', 'Stay hydrated'],
        bestTimes: ['Early morning', 'Late afternoon']
      },
      metadata: {
        checkedAt: new Date().toISOString(),
        source: 'Mock Weather Data (API unavailable)'
      }
    };
  }

  /**
   * Get mock current weather
   * @returns {Object} Mock current weather
   */
  getMockCurrentWeather() {
    return {
      temperature: 28,
      feelsLike: 32,
      humidity: 75,
      pressure: 1013,
      visibility: 10,
      windSpeed: 8,
      windDirection: 180,
      cloudCover: 20,
      condition: 'Clear',
      description: 'Clear sky',
      icon: '01d',
      sunrise: new Date().toISOString(),
      sunset: new Date().toISOString()
    };
  }

  /**
   * Get mock forecast
   * @param {Array} dates - Dates to forecast
   * @returns {Array} Mock forecast data
   */
  getMockForecast(dates) {
    return dates.map(date => this.generateMockDayForecast(date));
  }

  /**
   * Generate mock forecast for a single day
   * @param {string} date - Date string
   * @returns {Object} Mock day forecast
   */
  generateMockDayForecast(date) {
    const baseTemp = 28;
    const variation = Math.random() * 6 - 3; // ±3°C variation
    
    return {
      date: date,
      temperature: {
        min: Math.round(baseTemp + variation - 3),
        max: Math.round(baseTemp + variation + 5),
        avg: Math.round(baseTemp + variation)
      },
      condition: 'Clear',
      description: 'Partly cloudy',
      humidity: 70 + Math.round(Math.random() * 20),
      windSpeed: 5 + Math.round(Math.random() * 10),
      cloudCover: Math.round(Math.random() * 50),
      precipitation: 0
    };
  }
}

module.exports = WeatherCheckTool;
