# Deployment Guide for Krikbuzz Live

## Prerequisites

- Node.js 18+ 
- PostgreSQL database (Aiven recommended)
- Domain name (optional)

## Environment Setup

### 1. Database Setup

Create a PostgreSQL database on Aiven or any cloud provider:

```bash
# Get connection string like:
postgresql://avnadmin:password@host:port/database
```

### 2. Environment Variables

Create `backend/.env`:

```env
PORT=3000
NODE_ENV=production
DATABASE_URL=postgresql://avnadmin:password@host:port/database
JWT_SECRET=generate-a-strong-random-secret
ADMIN_EMAIL=your-admin@email.com
ADMIN_PASSWORD=strong-password
ADMIN_NAME=Admin
RUN_SIMULATOR=true
GROQ_API_KEY=optional-for-ai-features
```

### 3. Build Frontend

```bash
cd frontend
npm install
npm run build
```

This creates `frontend/dist` with production assets.

## Deployment Options

### Option 1: Vercel (Recommended for Frontend)

1. Push code to GitHub
2. Import project in Vercel
3. Set environment variables
4. Deploy

**Note**: Vercel is serverless, so WebSocket support requires additional configuration. Consider using a VPS for full WebSocket support.

### Option 2: Railway / Render

1. Connect GitHub repository
2. Select root directory
3. Configure build settings:
   - Build command: `cd frontend && npm run build`
   - Start command: `cd backend && npm start`
4. Add environment variables
5. Deploy

### Option 3: VPS (DigitalOcean, AWS EC2, etc.)

#### Install Node.js

```bash
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs
```

#### Clone and Setup

```bash
git clone <your-repo>
cd LiveProject
npm install
cd frontend && npm install && npm run build
cd ../backend && npm install
```

#### Use PM2 for Process Management

```bash
npm install -g pm2

# Start server
pm2 start backend/index.js --name krikbuzz

# Save PM2 config
pm2 save

# Setup auto-start on reboot
pm2 startup
```

#### Configure Nginx (Reverse Proxy)

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

#### SSL with Let's Encrypt

```bash
sudo apt-get install certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com
```

## Production Considerations

### Simulator Configuration

Only ONE server instance should run the simulator. Set:
- `RUN_SIMULATOR=true` on the primary instance
- `RUN_SIMULATOR=false` on all other instances

### Scaling

- **Horizontal Scaling**: Multiple server instances can handle API requests
- **WebSocket**: All instances can handle WebSocket connections
- **Database**: PostgreSQL handles concurrent connections
- **Redis**: (Optional) For caching and pub/sub if needed

### Monitoring

- Check `/api/health` endpoint
- Monitor PM2 logs: `pm2 logs krikbuzz`
- Set up uptime monitoring (UptimeRobot, Pingdom)

### Security

- Use strong JWT_SECRET
- Enable HTTPS in production
- Keep dependencies updated
- Use environment variables for secrets
- Enable rate limiting (already configured)

## Troubleshooting

### WebSocket Connection Issues

- Check firewall allows WebSocket connections
- Verify Nginx proxy configuration includes Upgrade headers
- Check browser console for errors

### Database Connection Issues

- Verify DATABASE_URL is correct
- Check database allows remote connections
- Verify SSL certificates if using SSL

### Simulator Not Running

- Ensure `RUN_SIMULATOR=true` is set
- Check logs for errors
- Verify match exists in database

## Backup Strategy

- Database backups: Use Aiven's built-in backup or pg_dump
- Code: Git repository
- Environment variables: Store securely

## Cost Estimation

- **Aiven PostgreSQL**: ~$19/month for basic plan
- **VPS (DigitalOcean)**: ~$6/month for basic droplet
- **Domain**: ~$12/year
- **Total**: ~$25-40/month for production

## Support

For issues, check:
- Server logs: `pm2 logs` or `npm start` output
- Browser console for frontend errors
- Database connection status
