# Deployment Guide

This guide covers deploying the AI Travel Agent API to various environments.

## Prerequisites

- Node.js 18+ and npm 8+
- OpenAI API key
- Domain name (for production)
- SSL certificate (for production)

## Environment Setup

### 1. Clone and Install

```bash
git clone https://github.com/your-org/ai-travel-agent.git
cd ai-travel-agent
npm install --production
```

### 2. Environment Configuration

```bash
cp .env.example .env
# Edit .env with your configuration
```

**Required Environment Variables:**
```env
NODE_ENV=production
PORT=3000
OPENAI_API_KEY=your_openai_api_key_here
JWT_SECRET=your_super_secret_jwt_key_here_minimum_32_characters
```

## Local Development

```bash
# Install all dependencies
npm install

# Start development server
npm run dev

# Run tests
npm test

# Check health
curl http://localhost:3000/health
```

## Production Deployment

### Option 1: Direct Node.js Deployment

1. **Server Setup**
   ```bash
   # On your server
   sudo apt update
   sudo apt install nodejs npm nginx
   
   # Create application user
   sudo useradd -m -s /bin/bash aitravel
   sudo su - aitravel
   ```

2. **Application Setup**
   ```bash
   # Clone repository
   git clone https://github.com/your-org/ai-travel-agent.git
   cd ai-travel-agent
   
   # Install dependencies
   npm install --production
   
   # Configure environment
   cp .env.example .env
   # Edit .env with production values
   ```

3. **Process Management with PM2**
   ```bash
   # Install PM2 globally
   npm install -g pm2
   
   # Start application
   pm2 start app.js --name "ai-travel-agent"
   
   # Save PM2 configuration
   pm2 save
   pm2 startup
   ```

4. **Nginx Configuration**
   ```nginx
   # /etc/nginx/sites-available/ai-travel-agent
   server {
       listen 80;
       server_name your-domain.com;
       
       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

5. **SSL with Let's Encrypt**
   ```bash
   sudo apt install certbot python3-certbot-nginx
   sudo certbot --nginx -d your-domain.com
   ```

### Option 2: Docker Deployment

1. **Build and Run**
   ```bash
   # Build image
   docker build -t ai-travel-agent .
   
   # Run container
   docker run -d \
     --name ai-travel-agent \
     -p 3000:3000 \
     --env-file .env \
     --restart unless-stopped \
     ai-travel-agent
   ```

2. **Docker Compose**
   ```bash
   # Start all services
   docker-compose up -d
   
   # Check status
   docker-compose ps
   
   # View logs
   docker-compose logs -f ai-travel-agent
   ```

### Option 3: Cloud Platform Deployment

#### Heroku

1. **Setup**
   ```bash
   # Install Heroku CLI
   npm install -g heroku
   
   # Login and create app
   heroku login
   heroku create your-app-name
   ```

2. **Configure Environment**
   ```bash
   heroku config:set NODE_ENV=production
   heroku config:set OPENAI_API_KEY=your_key
   heroku config:set JWT_SECRET=your_secret
   ```

3. **Deploy**
   ```bash
   git push heroku main
   heroku open
   ```

#### AWS EC2

1. **Launch EC2 Instance**
   - Choose Ubuntu 20.04 LTS
   - Configure security groups (ports 22, 80, 443)
   - Create or use existing key pair

2. **Setup Application**
   ```bash
   # Connect to instance
   ssh -i your-key.pem ubuntu@your-instance-ip
   
   # Install Node.js
   curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
   sudo apt-get install -y nodejs
   
   # Clone and setup application
   git clone https://github.com/your-org/ai-travel-agent.git
   cd ai-travel-agent
   npm install --production
   
   # Configure environment
   cp .env.example .env
   # Edit .env
   ```

3. **Setup Load Balancer (Optional)**
   - Create Application Load Balancer
   - Configure target groups
   - Setup health checks on `/health`

#### Google Cloud Platform

1. **App Engine Deployment**
   ```yaml
   # app.yaml
   runtime: nodejs18
   
   env_variables:
     NODE_ENV: production
     OPENAI_API_KEY: your_key
     JWT_SECRET: your_secret
   
   automatic_scaling:
     min_instances: 1
     max_instances: 10
   ```

2. **Deploy**
   ```bash
   gcloud app deploy
   gcloud app browse
   ```

## Environment-Specific Configurations

### Development
```env
NODE_ENV=development
LOG_LEVEL=debug
MOCK_EXTERNAL_APIS=true
ENABLE_API_DOCS=true
RATE_LIMIT_MAX_REQUESTS=1000
```

### Staging
```env
NODE_ENV=staging
LOG_LEVEL=info
MOCK_EXTERNAL_APIS=false
ENABLE_API_DOCS=true
RATE_LIMIT_MAX_REQUESTS=500
```

### Production
```env
NODE_ENV=production
LOG_LEVEL=warn
MOCK_EXTERNAL_APIS=false
ENABLE_API_DOCS=false
RATE_LIMIT_MAX_REQUESTS=100
FORCE_HTTPS=true
TRUST_PROXY=true
```

## Monitoring and Logging

### Health Checks

Setup monitoring for these endpoints:
- `GET /health` - Basic health check
- `GET /api/health` - Detailed health check
- `GET /api/health/openai` - OpenAI service check

### Log Management

1. **File Logging**
   ```bash
   # View logs
   tail -f logs/app.log
   
   # Rotate logs
   sudo logrotate /etc/logrotate.d/ai-travel-agent
   ```

2. **Centralized Logging**
   - ELK Stack (Elasticsearch, Logstash, Kibana)
   - Splunk
   - CloudWatch (AWS)
   - Stackdriver (GCP)

### Monitoring Tools

1. **Application Monitoring**
   - New Relic
   - DataDog
   - AppDynamics

2. **Infrastructure Monitoring**
   - Prometheus + Grafana
   - CloudWatch
   - Google Cloud Monitoring

## Security Considerations

### Production Security Checklist

- [ ] HTTPS enabled and enforced
- [ ] Strong JWT secrets (32+ characters)
- [ ] Rate limiting enabled
- [ ] CORS configured for your domain
- [ ] Security headers enabled (Helmet)
- [ ] Input validation and sanitization
- [ ] Error handling without information leakage
- [ ] Regular security updates
- [ ] Firewall configured
- [ ] Access logs enabled

### SSL/TLS Configuration

```nginx
# Strong SSL configuration
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
ssl_prefer_server_ciphers off;
ssl_session_cache shared:SSL:10m;
ssl_session_timeout 10m;
```

## Performance Optimization

### Node.js Optimization

```bash
# Set Node.js production flags
export NODE_ENV=production
export NODE_OPTIONS="--max-old-space-size=2048"
```

### Nginx Optimization

```nginx
# Enable gzip compression
gzip on;
gzip_vary on;
gzip_min_length 1024;
gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;

# Enable caching for static assets
location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
}
```

### Database Optimization (if using)

- Connection pooling
- Query optimization
- Indexing strategy
- Read replicas for scaling

## Scaling Strategies

### Horizontal Scaling

1. **Load Balancer Setup**
   ```nginx
   upstream ai_travel_agent {
       server 127.0.0.1:3000;
       server 127.0.0.1:3001;
       server 127.0.0.1:3002;
   }
   ```

2. **Session Management**
   - Use stateless JWT tokens
   - External session store (Redis)
   - Sticky sessions (if needed)

### Vertical Scaling

- Increase server resources (CPU, RAM)
- Optimize Node.js memory usage
- Database performance tuning

## Backup and Recovery

### Application Backup

```bash
# Backup application files
tar -czf ai-travel-agent-backup-$(date +%Y%m%d).tar.gz /path/to/app

# Backup environment configuration
cp .env .env.backup.$(date +%Y%m%d)
```

### Database Backup (if using)

```bash
# MongoDB backup
mongodump --db ai-travel-agent --out backup/

# PostgreSQL backup
pg_dump ai_travel_agent > backup/ai_travel_agent_$(date +%Y%m%d).sql
```

## Troubleshooting

### Common Issues

1. **Port Already in Use**
   ```bash
   # Find process using port
   lsof -i :3000
   
   # Kill process
   kill -9 <PID>
   ```

2. **Permission Denied**
   ```bash
   # Fix file permissions
   chmod +x app.js
   chown -R aitravel:aitravel /path/to/app
   ```

3. **Memory Issues**
   ```bash
   # Increase Node.js memory limit
   export NODE_OPTIONS="--max-old-space-size=4096"
   ```

### Log Analysis

```bash
# Check error logs
grep "ERROR" logs/app.log | tail -20

# Monitor real-time logs
tail -f logs/app.log | grep -E "(ERROR|WARN)"

# Check system resources
htop
df -h
free -m
```

## Maintenance

### Regular Maintenance Tasks

1. **Security Updates**
   ```bash
   # Update dependencies
   npm audit
   npm audit fix
   
   # Update system packages
   sudo apt update && sudo apt upgrade
   ```

2. **Log Rotation**
   ```bash
   # Setup logrotate
   sudo nano /etc/logrotate.d/ai-travel-agent
   ```

3. **Performance Monitoring**
   - Monitor response times
   - Check error rates
   - Monitor resource usage
   - Review cost tracking

### Deployment Automation

```bash
#!/bin/bash
# deploy.sh - Simple deployment script

set -e

echo "Starting deployment..."

# Pull latest code
git pull origin main

# Install dependencies
npm install --production

# Run tests
npm test

# Restart application
pm2 restart ai-travel-agent

# Health check
sleep 5
curl -f http://localhost:3000/health

echo "Deployment completed successfully!"
```

## Support

For deployment issues:
- **Documentation**: This deployment guide
- **Issues**: GitHub Issues
- **Email**: team@ai-travel-agent.com
- **Emergency**: Create GitHub issue with "urgent" label

---

**Remember**: Always test deployments in a staging environment before production!
