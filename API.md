# AI Travel Agent API Documentation

## Overview

The AI Travel Agent API provides intelligent travel planning services for Indian blue flag beaches using a Planner-Executor AI architecture. The API uses OpenAI's GPT-4 with function calling to provide comprehensive travel planning services.

## Base URL

```
Development: http://localhost:3000
Production: https://your-domain.com
```

## Authentication

The API supports optional JWT authentication. For development and testing, you can get a demo token:

```http
GET /demo/token
```

Include the token in subsequent requests:

```http
Authorization: Bearer <your_token_here>
```

## Rate Limits

- **General API**: 100 requests per 15 minutes per IP
- **Planning Sessions**: 10 sessions per hour per user
- **Conversations**: 20 messages per 5 minutes per session
- **Cost Limits**: $10 per hour per user (configurable)

## Response Format

All API responses follow this structure:

```json
{
  "success": true|false,
  "data": { ... },
  "error": "error_type",
  "message": "Human readable message",
  "details": "Additional details",
  "requestId": "unique_request_id",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

## Endpoints

### Health & Status

#### GET /health
Basic health check endpoint.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "uptime": 3600,
  "version": "1.0.0"
}
```

#### GET /api/health
Detailed health check with service status.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "services": {
    "api": "healthy",
    "openai": "healthy",
    "tools": "healthy"
  },
  "toolsDetail": {
    "overall": "healthy",
    "totalTools": 6,
    "healthyTools": 6
  }
}
```

### Travel Planning

#### POST /api/travel/plan
Start a new trip planning session.

**Request Body:**
```json
{
  "request": "Plan a 5-day trip to blue flag beaches in India for 2 people",
  "preferences": {
    "budget": "moderate",
    "accommodation": "hotel",
    "activities": ["swimming", "water_sports", "cultural"],
    "dietary": ["vegetarian"],
    "accessibility": false,
    "travelStyle": "balanced"
  },
  "tripDetails": {
    "startDate": "2024-03-15",
    "duration": 5,
    "travelers": 2,
    "destination": "Goa"
  }
}
```

**Validation Rules:**
- `request`: 10-1000 characters, required
- `preferences.budget`: "budget", "moderate", or "luxury"
- `preferences.accommodation`: "hotel", "resort", "guesthouse", "homestay", or "camping"
- `preferences.activities`: Array of valid activity types
- `tripDetails.duration`: 1-30 days
- `tripDetails.travelers`: 1-10 people

**Response:**
```json
{
  "success": true,
  "sessionId": "uuid-v4",
  "message": "Trip planning started successfully",
  "initialPlan": "AI-generated initial planning response",
  "status": {
    "phase": "planning",
    "completedTasks": 0,
    "pendingTasks": 6
  },
  "data": {
    "sessionId": "uuid-v4",
    "planningStarted": true,
    "estimatedCompletion": "5-10 minutes"
  }
}
```

#### GET /api/travel/status/{sessionId}
Get the current status of a planning session.

**Parameters:**
- `sessionId`: UUID of the planning session

**Response:**
```json
{
  "success": true,
  "sessionId": "uuid-v4",
  "status": {
    "sessionState": "active",
    "agentState": "planning",
    "currentIteration": 3,
    "maxIterations": 15
  },
  "progress": {
    "phase": "executing",
    "completedTasks": 3,
    "pendingTasks": 3,
    "conversationLength": 8
  },
  "data": {
    "tripContext": {
      "destination": "Indian Blue Flag Beaches",
      "duration": 5,
      "travelers": 2
    },
    "researchData": {
      "beaches": [...],
      "weather": {...},
      "accommodations": [...]
    },
    "costTracking": {
      "totalCost": 2.45,
      "totalTokens": 12500,
      "costLimit": 10.00
    }
  }
}
```

#### POST /api/travel/continue/{sessionId}
Continue or modify an existing planning conversation.

**Parameters:**
- `sessionId`: UUID of the planning session

**Request Body:**
```json
{
  "message": "Can you suggest more budget-friendly options?",
  "action": "continue"
}
```

**Validation Rules:**
- `message`: 1-1000 characters, required
- `action`: "continue", "modify", or "restart"

**Response:**
```json
{
  "success": true,
  "sessionId": "uuid-v4",
  "response": "AI agent response to your message",
  "terminated": false,
  "result": {
    "completed": false,
    "iterations": 4,
    "results": {...}
  }
}
```

#### GET /api/travel/itinerary/{sessionId}
Get the final itinerary for a completed planning session.

**Parameters:**
- `sessionId`: UUID of the planning session
- `format`: "json" or "summary" (query parameter)

**Response (format=json):**
```json
{
  "success": true,
  "sessionId": "uuid-v4",
  "format": "json",
  "data": {
    "itinerary": {
      "summary": {...},
      "validation": {...},
      "recommendations": {...}
    },
    "researchData": {
      "beaches": [...],
      "accommodations": [...],
      "activities": [...],
      "budgetBreakdown": {...}
    },
    "tripContext": {...},
    "userPreferences": {...}
  },
  "metadata": {
    "generatedAt": "2024-01-01T00:00:00.000Z",
    "planningCompleted": true,
    "totalCost": 3.25
  }
}
```

**Response (format=summary):**
```json
{
  "success": true,
  "sessionId": "uuid-v4",
  "format": "summary",
  "data": {
    "summary": {
      "title": "5-Day Blue Flag Beach Adventure",
      "description": "Explore pristine beaches...",
      "totalBudget": 45000,
      "currency": "INR"
    },
    "highlights": {
      "beaches": [
        {
          "name": "Shivrajpur Beach",
          "state": "Gujarat",
          "rating": 4.8
        }
      ],
      "topActivities": [...],
      "accommodation": {...},
      "totalBudget": 45000
    }
  }
}
```

#### DELETE /api/travel/session/{sessionId}
Delete a planning session and its data.

**Parameters:**
- `sessionId`: UUID of the planning session

**Response:**
```json
{
  "success": true,
  "sessionId": "uuid-v4",
  "message": "Planning session deleted successfully"
}
```

#### GET /api/travel/sessions
Get user's planning sessions (requires authentication).

**Response:**
```json
{
  "success": true,
  "sessions": [],
  "message": "Session history feature coming soon"
}
```

### Tool Health Checks

#### GET /api/health/tools
Check the health status of all available tools.

**Response:**
```json
{
  "success": true,
  "overall": "healthy",
  "totalTools": 6,
  "healthyTools": 6,
  "tools": {
    "beach_research": {
      "status": "healthy",
      "description": "Research blue flag beaches in India",
      "lastChecked": "2024-01-01T00:00:00.000Z"
    },
    "weather_check": {
      "status": "healthy",
      "description": "Check weather conditions",
      "lastChecked": "2024-01-01T00:00:00.000Z"
    }
  },
  "checkedAt": "2024-01-01T00:00:00.000Z"
}
```

#### GET /api/health/openai
Check OpenAI service connectivity and status.

**Response:**
```json
{
  "success": true,
  "status": "healthy",
  "apiKeyValid": true,
  "availableModels": [
    {
      "id": "gpt-4-1106-preview",
      "created": 1699046015,
      "owned_by": "system"
    }
  ],
  "modelCount": 15,
  "checkedAt": "2024-01-01T00:00:00.000Z"
}
```

## Error Codes

### HTTP Status Codes

- `200` - Success
- `201` - Created (new planning session)
- `400` - Bad Request (validation error)
- `401` - Unauthorized (authentication required)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found (session not found)
- `429` - Too Many Requests (rate limited)
- `500` - Internal Server Error
- `503` - Service Unavailable

### Error Types

- `VALIDATION_ERROR` - Request validation failed
- `AUTHENTICATION_ERROR` - Authentication failed
- `AUTHORIZATION_ERROR` - Insufficient permissions
- `RATE_LIMITED` - Rate limit exceeded
- `AGENT_ERROR` - AI agent processing error
- `TOOL_ERROR` - Tool execution error
- `EXTERNAL_API_ERROR` - External service error
- `TIMEOUT_ERROR` - Request timeout
- `COST_LIMIT_ERROR` - Cost limit exceeded

### Error Response Example

```json
{
  "success": false,
  "error": "VALIDATION_ERROR",
  "message": "Request validation failed",
  "details": [
    {
      "field": "request",
      "message": "Request must be at least 10 characters long",
      "value": "short",
      "location": "body"
    }
  ],
  "requestId": "req_123456789",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

## Data Models

### Trip Context
```json
{
  "originalRequest": "User's original request",
  "destination": "Indian Blue Flag Beaches",
  "duration": 5,
  "travelers": 2,
  "startDate": "2024-03-15",
  "endDate": "2024-03-20",
  "preferences": {...}
}
```

### Beach Information
```json
{
  "id": "beach_001",
  "name": "Shivrajpur Beach",
  "state": "Gujarat",
  "district": "Devbhumi Dwarka",
  "blueFlagCertified": true,
  "certificationYear": 2020,
  "coordinates": {
    "latitude": 22.2394,
    "longitude": 68.9678
  },
  "facilities": [...],
  "activities": [...],
  "bestTimeToVisit": "October to March",
  "accessibility": {...},
  "nearbyAttractions": [...],
  "rating": 4.8,
  "description": "..."
}
```

### Accommodation
```json
{
  "id": "acc_001",
  "name": "Seaside Luxury Resort",
  "type": "resort",
  "rating": 4.8,
  "reviewCount": 1250,
  "pricePerNight": 12000,
  "currency": "INR",
  "distanceFromBeach": 0.2,
  "amenities": [...],
  "roomTypes": [...],
  "cancellationPolicy": "...",
  "coordinates": {...},
  "contactInfo": {...}
}
```

## SDK Examples

### JavaScript/Node.js

```javascript
const axios = require('axios');

class AITravelAgentClient {
  constructor(baseURL = 'http://localhost:3000', token = null) {
    this.baseURL = baseURL;
    this.token = token;
  }

  async startPlanning(request, preferences = {}, tripDetails = {}) {
    const response = await axios.post(`${this.baseURL}/api/travel/plan`, {
      request,
      preferences,
      tripDetails
    }, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : {}
    });
    
    return response.data;
  }

  async getStatus(sessionId) {
    const response = await axios.get(`${this.baseURL}/api/travel/status/${sessionId}`, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : {}
    });
    
    return response.data;
  }

  async continueConversation(sessionId, message, action = 'continue') {
    const response = await axios.post(`${this.baseURL}/api/travel/continue/${sessionId}`, {
      message,
      action
    }, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : {}
    });
    
    return response.data;
  }

  async getItinerary(sessionId, format = 'json') {
    const response = await axios.get(`${this.baseURL}/api/travel/itinerary/${sessionId}?format=${format}`, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : {}
    });
    
    return response.data;
  }
}

// Usage example
const client = new AITravelAgentClient();

async function planTrip() {
  try {
    // Start planning
    const planning = await client.startPlanning(
      "Plan a 5-day trip to blue flag beaches in India for 2 people",
      { budget: "moderate", activities: ["swimming", "cultural"] },
      { duration: 5, travelers: 2 }
    );
    
    console.log('Planning started:', planning.sessionId);
    
    // Check status periodically
    let status;
    do {
      await new Promise(resolve => setTimeout(resolve, 10000)); // Wait 10 seconds
      status = await client.getStatus(planning.sessionId);
      console.log('Status:', status.progress);
    } while (status.status.sessionState === 'active');
    
    // Get final itinerary
    const itinerary = await client.getItinerary(planning.sessionId);
    console.log('Final itinerary:', itinerary.data);
    
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
  }
}

planTrip();
```

### Python

```python
import requests
import time
import json

class AITravelAgentClient:
    def __init__(self, base_url="http://localhost:3000", token=None):
        self.base_url = base_url
        self.token = token
        self.headers = {"Authorization": f"Bearer {token}"} if token else {}
    
    def start_planning(self, request, preferences=None, trip_details=None):
        data = {
            "request": request,
            "preferences": preferences or {},
            "tripDetails": trip_details or {}
        }
        
        response = requests.post(
            f"{self.base_url}/api/travel/plan",
            json=data,
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()
    
    def get_status(self, session_id):
        response = requests.get(
            f"{self.base_url}/api/travel/status/{session_id}",
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()
    
    def continue_conversation(self, session_id, message, action="continue"):
        data = {"message": message, "action": action}
        
        response = requests.post(
            f"{self.base_url}/api/travel/continue/{session_id}",
            json=data,
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()
    
    def get_itinerary(self, session_id, format="json"):
        response = requests.get(
            f"{self.base_url}/api/travel/itinerary/{session_id}?format={format}",
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()

# Usage example
client = AITravelAgentClient()

def plan_trip():
    try:
        # Start planning
        planning = client.start_planning(
            "Plan a 5-day trip to blue flag beaches in India for 2 people",
            {"budget": "moderate", "activities": ["swimming", "cultural"]},
            {"duration": 5, "travelers": 2}
        )
        
        print(f"Planning started: {planning['sessionId']}")
        
        # Check status periodically
        while True:
            time.sleep(10)  # Wait 10 seconds
            status = client.get_status(planning['sessionId'])
            print(f"Status: {status['progress']}")
            
            if status['status']['sessionState'] != 'active':
                break
        
        # Get final itinerary
        itinerary = client.get_itinerary(planning['sessionId'])
        print(f"Final itinerary: {json.dumps(itinerary['data'], indent=2)}")
        
    except requests.exceptions.RequestException as e:
        print(f"Error: {e}")

plan_trip()
```

## Webhooks (Future Feature)

The API will support webhooks for real-time updates on planning progress:

```json
{
  "event": "planning.completed",
  "sessionId": "uuid-v4",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "data": {
    "status": "completed",
    "itinerary": {...}
  }
}
```

## Support

- **Documentation**: This API documentation
- **Issues**: GitHub Issues for bug reports
- **Email**: team@ai-travel-agent.com
- **Response Time**: 24-48 hours for support requests

---

**API Version**: 1.0.0  
**Last Updated**: January 2024
