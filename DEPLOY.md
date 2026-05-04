# VERA Protocol — Deployment Guide

Complete step-by-step instructions to deploy VERA Protocol on Vercel + Supabase + Upstash (free tier).

## Overview

This architecture uses three cloud services:
- **Vercel**: Serverless functions + static hosting (frontend)
- **Supabase**: PostgreSQL database + authentication + Row-Level Security
- **Upstash**: Redis for ephemeral challenge storage and rate limiting

**Estimated setup time**: 15-20 minutes
**Monthly cost**: $0 (all free tiers)

---

## Part 1: Supabase Setup

### 1.1 Create Supabase Project

1. Go to [supabase.com](https://supabase.com)
2. Sign up / log in
3. Click "New Project"
4. **Project name**: `vera-protocol`
5. **Database password**: Create strong password, save it
6. **Region**: Choose closest to your users
7. Click "Create new project" (takes 1-2 minutes)

### 1.2 Run Database Schema

1. In Supabase dashboard, go to **SQL Editor**
2. Click "New Query"
3. Copy entire contents of `supabase/schema.sql`
4. Paste into query editor
5. Click "Run"
6. Verify all tables created (api_keys, verifications, usage_events)

### 1.3 Get Credentials

In Supabase dashboard:

1. Go to **Settings → API**
2. Copy **Project URL** → save as `SUPABASE_URL`
3. Under "Project API keys":
   - Copy **anon public** key → save as `SUPABASE_ANON_KEY`
   - Copy **service_role** key → save as `SUPABASE_SERVICE_ROLE_KEY`

### 1.4 Configure Authentication

1. Go to **Authentication → Providers**
2. Find **Email**:
   - Toggle "Confirm email required" to **OFF** (faster signup)
   - Toggle "Enable email signup" to **ON**
3. Under "Email → Other providers":
   - Toggle "Magic Link signup" to **ON**
4. Click "Save"

### 1.5 (Optional) Customize Email Template

1. Go to **Email Templates → Magic Link**
2. Under "Email body", find the link button text
3. Change "Confirm your email" → "Access Developer Console"
4. Click "Save"

---

## Part 2: Upstash Setup

### 2.1 Create Redis Database

1. Go to [upstash.com](https://upstash.com)
2. Sign up / log in
3. Go to **Redis**
4. Click "Create Database"
5. **Name**: `vera-challenges`
6. **Region**: Same as Supabase
7. **Eviction**: Keep default
8. Click "Create"

### 2.2 Get Credentials

In Upstash console:

1. Open your `vera-challenges` database
2. Go to **REST API** tab
3. Copy **Endpoint** (URL) → save as `UPSTASH_REDIS_REST_URL`
4. Copy **Token** → save as `UPSTASH_REDIS_REST_TOKEN`

---

## Part 3: Environment Variables

### 3.1 Create `.env.local`

In your project root, create `.env.local`:

```
# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...

# Upstash Redis
UPSTASH_REDIS_REST_URL=https://your-db.upstash.io
UPSTASH_REDIS_REST_TOKEN=AAbRx...

# VERA JWT Signing
VERA_JWT_SECRET=use-a-strong-random-string-min-32-chars-CHANGE_ME_IN_PRODUCTION

# WebAuthn Config
VERA_RP_ID=localhost
VERA_RP_NAME=VERA Protocol
VERA_ORIGIN=http://localhost:3000
```

**For production deployment**:
- Generate secure `VERA_JWT_SECRET` (use `openssl rand -base64 32`)
- Update `VERA_RP_ID` to your domain (e.g., `vera-protocol.io`)
- Update `VERA_ORIGIN` to your production URL (e.g., `https://vera-protocol.io`)

### 3.2 Test Locally

```bash
npm install
npm run dev
```

Visit `http://localhost:3000/dashboard` and test authentication flow.

---

## Part 4: Vercel Deployment

### 4.1 Connect Git Repository

1. Push your code to GitHub (if not already)
2. Go to [vercel.com](https://vercel.com)
3. Sign up / log in with GitHub
4. Click "New Project"
5. Find your `vera-protocol` repository
6. Click "Import"

### 4.2 Configure Environment Variables

1. In Vercel project settings:
2. Go to **Settings → Environment Variables**
3. Add each variable from `.env.local`:
   - Name, Value, select "Development, Preview, Production"
4. Click "Save"

### 4.3 Deploy

1. Vercel auto-deploys on GitHub push
2. Or manually: Click "Deploy" button in Vercel dashboard
3. Wait for deployment to complete
4. Note your deployment URL (e.g., `https://vera-protocol.vercel.app`)

### 4.4 Update Production Config

After deployment:

1. Update Supabase **Settings → API**:
   - Add your Vercel URL to "CORS allowed origins": `https://your-deployment.vercel.app`

2. Update `.env.local` and re-deploy:
   ```
   VERA_RP_ID=your-deployment.vercel.app
   VERA_ORIGIN=https://your-deployment.vercel.app
   ```

3. In Supabase **Authentication → Redirect URLs**:
   - Add `https://your-deployment.vercel.app/dashboard`

---

## Part 5: Testing

### 5.1 Test Magic Link Auth

1. Open `https://your-deployment.vercel.app/dashboard`
2. Click "Magic Link" tab
3. Enter test email
4. Check email for sign-in link
5. Click link → should see dashboard

### 5.2 Test Password Auth

1. Go back to dashboard
2. Click "Password" tab
3. Toggle "Create Account"
4. Enter email + password
5. Click "Create Account"
6. Should be signed in to dashboard

### 5.3 Test API Keys

1. On Overview tab, find "Quick Integration"
2. Click "Copy Snippet"
3. Create a test HTML file with snippet:

```html
<!DOCTYPE html>
<html>
<body>
  <script
    src="https://cdn.vera-protocol.io/sdk/vera.min.js"
    data-vera-key="pk_live_xxxxx"
    async></script>
  <button onclick="window.VERA.verify()">Prove Humanity</button>
  <div id="result"></div>
  <script>
    window.VERA_CALLBACK = (token) => {
      document.getElementById('result').textContent = 'Token: ' + token;
      // Verify token on your backend
    };
  </script>
</body>
</html>
```

4. Open file in browser
5. Click "Prove Humanity" button
6. Complete WebAuthn handshake
7. Receive JWT token

### 5.4 Verify Token on Backend

```bash
curl -X POST https://your-deployment.vercel.app/api/v1/token/validate \
  -H "Content-Type: application/json" \
  -d '{
    "token": "eyJhbGc..."
  }'
```

Response should be:
```json
{
  "valid": true,
  "credentialId": "abcd1234...",
  "userId": "uuid",
  "issuedAt": "2026-05-03T...",
  "expiresAt": "2026-05-04T..."
}
```

---

## Part 6: Custom Domain (Optional)

### 6.1 Connect Domain to Vercel

1. In Vercel project: **Settings → Domains**
2. Enter your domain (e.g., `vera-protocol.io`)
3. Follow Vercel's DNS setup instructions
4. Usually takes 2-48 hours to propagate

### 6.2 Update Environment Variables

After domain is live:

```
VERA_RP_ID=vera-protocol.io
VERA_ORIGIN=https://vera-protocol.io
```

Re-deploy to production.

---

## Part 7: Monitoring & Logs

### 7.1 View Deployment Logs

**Vercel**:
- Dashboard → Deployments → Click any deployment → View logs

**Supabase**:
- Dashboard → Logs → View SQL queries and auth events

**Upstash**:
- Dashboard → Database → Analytics

### 7.2 Common Issues

**"Challenge expired"**
- Challenges stored in Upstash with 5-minute TTL
- Make sure Redis endpoint is reachable from Vercel

**"Service role key not found"**
- Verify `SUPABASE_SERVICE_ROLE_KEY` is set in Vercel env vars
- Only serverless functions have access (never frontend)

**"Invalid attestation format"**
- WebAuthn attestation is device-specific
- Some browsers/devices may not support it
- Fallback to password auth available

**"Rate limit exceeded"**
- Max 10 challenges per hour per IP address
- Imposed by Upstash to prevent abuse

---

## Part 8: Security Checklist

- [ ] `VERA_JWT_SECRET` is randomized and min 32 characters
- [ ] `SUPABASE_SERVICE_ROLE_KEY` is **never** used in frontend code
- [ ] API keys are hashed in database (never plaintext)
- [ ] Row-Level Security policies are enabled
- [ ] HTTPS enforced on all endpoints
- [ ] CORS headers restricted to known origins
- [ ] Rate limiting enabled on challenge endpoint
- [ ] Magic link emails are from your domain
- [ ] Vercel environment variables marked as "Production"

---

## Part 9: Next Steps

1. **Customize branding**: Update assets/css/vera.css colors and fonts
2. **Add integration docs**: Expand docs.html with customer guides
3. **Set up monitoring**: Connect Supabase alerts to your email
4. **Plan features**: Consider 2FA, social auth, credential recovery
5. **Gather feedback**: Deploy and get user feedback before v1.0

---

## Support Resources

- Vercel Docs: https://vercel.com/docs
- Supabase Docs: https://supabase.com/docs
- Upstash Docs: https://upstash.com/docs
- WebAuthn Spec: https://w3c.github.io/webauthn/
- JWT Best Practices: https://tools.ietf.org/html/rfc8725

---

**Deployment complete!** Your VERA Protocol instance is now live and ready for integration.
