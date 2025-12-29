# Environment Variables for XAHEEN (Supabase-Only Architecture)

## Frontend (Web App)

# Create apps/frontend/.env

VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here

## MCP Server (XAHEEN MCP)

# Create xaheen-mcp/.env

SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key-here
OPENAI_API_KEY=sk-your-openai-key-here # For vector embeddings

## Backend API (if using FastAPI backend)

# Create web-api/.env

SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key-here

## How to Get These Values:

1. **SUPABASE_URL**: Go to your Supabase project → Settings → API → Project URL
2. **SUPABASE_ANON_KEY**: Settings → API → Project API keys → anon public
3. **SUPABASE_SERVICE_KEY**: Settings → API → Project API keys → service_role
   (KEEP SECRET!)
4. **OPENAI_API_KEY**: From https://platform.openai.com/api-keys

## Security Notes:

- NEVER commit service_role keys to git
- Use anon keys for frontend (browser)
- Use service_role keys only for backend/MCP (server-side)
- Add .env to .gitignore
