# Vidyai — Deployment Guide
## From files on your computer → live link in 20 minutes

---

## WHAT YOU NEED FIRST
- A free GitHub account → github.com
- A free Vercel account → vercel.com (sign up with GitHub)
- Your Anthropic API key → console.anthropic.com

---

## STEP 1 — Install tools on your computer (5 min)

Install Node.js if you don't have it:
→ Download from nodejs.org, install, restart terminal

Install Git if you don't have it:
→ Download from git-scm.com/downloads, install

---

## STEP 2 — Set up the project folder (3 min)

Open Terminal (Mac) or Command Prompt (Windows), then run:

```
# Navigate to your Desktop
cd ~/Desktop

# Create the project
mkdir vidyai
cd vidyai
```

Now copy ALL of these files into the vidyai folder,
keeping the folder structure exactly as shown:

```
vidyai/
├── package.json
├── vite.config.js
├── vercel.json
├── index.html
├── public/
│   └── favicon.svg
├── api/
│   └── claude.js          ← the secure proxy (keeps your API key safe)
└── src/
    ├── main.jsx
    └── App.jsx             ← the main app (copy from jee-prep-ai.jsx)
```

---

## STEP 3 — Test it locally (2 min)

In your terminal, inside the vidyai folder:

```
npm install
npm run dev
```

Open http://localhost:5173 in your browser.
The app will load but API calls won't work yet (no key set locally).
That's fine — we'll test fully after deploy.

---

## STEP 4 — Push to GitHub (3 min)

On github.com → click "New repository" → name it "vidyai" → Create.

Then in your terminal:

```
git init
git add .
git commit -m "Initial deploy"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/vidyai.git
git push -u origin main
```

Replace YOUR_USERNAME with your actual GitHub username.

---

## STEP 5 — Deploy on Vercel (5 min)

1. Go to vercel.com → click "Add New Project"
2. Click "Import" next to your vidyai repository
3. Keep all default settings → click "Deploy"
4. Wait ~60 seconds → Vercel gives you a link like:
   https://vidyai-abc123.vercel.app

BUT it won't work yet — you need to add your API key.

---

## STEP 6 — Add your API key securely (2 min)

In Vercel:
1. Go to your project → Settings → Environment Variables
2. Add a new variable:
   - Name:  ANTHROPIC_API_KEY
   - Value: your key from console.anthropic.com (starts with sk-ant-...)
   - Environments: check Production, Preview, Development
3. Click Save
4. Go to Deployments → click the 3 dots → Redeploy

Your app is now live and secure. Share the link.

---

## STEP 7 — Custom domain (optional, ₹800/year)

1. Buy vidyai.in on GoDaddy or Namecheap
2. In Vercel → Settings → Domains → Add "vidyai.in"
3. Vercel shows you DNS records to add
4. In GoDaddy/Namecheap → DNS settings → add those records
5. Wait 10-30 minutes → done

---

## STEP 8 — Get on Google (5 min, takes 1-2 weeks to appear)

1. Go to search.google.com/search-console
2. Add your domain/URL
3. Verify ownership (Vercel makes this easy via the meta tag method)
4. Submit your sitemap: yoursite.com/sitemap.xml
   (Vite doesn't auto-generate this, but just submitting the URL is enough to start)

Google will crawl and index your site within 1-2 weeks.

---

## MAKING UPDATES AFTER LAUNCH

Every time you change the code:

```
git add .
git commit -m "describe what you changed"
git push
```

Vercel automatically rebuilds and deploys in ~45 seconds.
No downtime. Your link stays the same.

---

## TROUBLESHOOTING

"API not working" → Check Environment Variables in Vercel are set correctly
"Build failed" → Check the Vercel logs, usually a missing import or syntax error
"White screen" → Open browser console (F12) and look for the error message
"Changes not showing" → Hard refresh: Ctrl+Shift+R (Windows) or Cmd+Shift+R (Mac)

---

## YOUR LIVE CHECKLIST

[ ] npm run dev works locally
[ ] Pushed to GitHub
[ ] Deployed on Vercel
[ ] ANTHROPIC_API_KEY set in Vercel environment variables
[ ] Redeployed after adding key
[ ] Tested live link — generate questions works
[ ] (Optional) Custom domain added
[ ] (Optional) Submitted to Google Search Console
