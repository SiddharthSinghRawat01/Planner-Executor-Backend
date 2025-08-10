# AI Travel Agent - Planner-Executor System

A production-ready Node.js Express API implementing a Planner-Executor AI Travel Agent using the Autogen framework. The system specializes in planning multi-day trips to Indian blue flag beaches.

## Features

### Core Architecture
- **Planner-Executor Pattern**: Intelligent planning agent breaks down travel requests into actionable tasks
- **Agent State Management**: Persistent conversation state with trip context tracking
- **Function Calling Tools**: Comprehensive travel research and planning capabilities
- **Autogen Integration**: GroupChat configuration with proper message flow

### Production Features
- JWT authentication middleware
- Request validation using Joi
- Rate limiting and CORS configuration
- Comprehensive error handling
- Request logging and monitoring
- Session management for agent state
- Input sanitization and security guardrails

### API Endpoints
- `POST /api/travel/plan` - Start new trip planning
- `GET /api/travel/status/:sessionId` - Get planning progress
- `POST /api/travel/continue/:sessionId` - Continue planning conversation
- `GET /api/travel/itinerary/:sessionId` - Get final itinerary

## Quick Start

### Prerequisites
- Node.js >= 18.0.0
- npm >= 8.0.0
- OpenAI API key

### Installation

1. Clone the repository:
```bash
git clone https://github.com/your-org/ai-travel-agent.git
cd ai-travel-agent
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your API keys and configuration
```

4. Start the development server:
```bash
npm run dev
```

The API will be available at `http://localhost:3000`

## Environment Configuration

Key environment variables to configure:

```env
OPENAI_API_KEY=your_openai_api_key_here
JWT_SECRET=your_super_secret_jwt_key_here
WEATHER_API_KEY=your_weather_api_key_here
```

## Project Structure

```
/src
  /agents          # Planner and executor agent definitions
  /tools           # Function calling implementations
  /middleware      # Auth, validation, logging middleware
  /routes          # API endpoints
  /models          # AgentState and data models
  /services        # OpenAI and external API services
  /utils           # Helper functions and constants
  /config          # Environment and autogen configuration
```

## Usage Example

### Start Trip Planning
```bash
curl -X POST http://localhost:3000/api/travel/plan \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "request": "Plan a 10-day trip to blue flag beaches in India",
    "preferences": {
      "budget": "moderate",
      "activities": ["swimming", "water sports", "sightseeing"],
      "accommodation": "hotel"
    }
  }'
```

### Check Planning Status
```bash
curl -X GET http://localhost:3000/api/travel/status/SESSION_ID \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## Development

### Scripts
- `npm run dev` - Start development server with hot reload
- `npm test` - Run test suite
- `npm run lint` - Run ESLint
- `npm run format` - Format code with Prettier

### Testing
```bash
npm test                # Run all tests
npm run test:watch      # Run tests in watch mode
npm run test:coverage   # Run tests with coverage report
```

## Security Features

- JWT-based authentication
- Request rate limiting
- Input validation and sanitization
- CORS protection
- Helmet security headers
- Agent conversation timeouts
- Cost monitoring for OpenAI usage
- Content filtering for tool outputs

## Monitoring and Logging

The application includes comprehensive logging using Winston:
- Request/response logging
- Agent decision tracking
- Tool execution monitoring
- Error tracking and alerting

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Run the test suite
6. Submit a pull request

## License

MIT License - see LICENSE file for details.
