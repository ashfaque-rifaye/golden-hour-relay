# Vercel front door

The relay server keeps live state in memory and streams updates (SSE) to every screen, so it runs on
Google Cloud Run (`asia-south1`). This Vercel project is a thin proxy in front of it: every path is rewritten
to the Cloud Run service. Deploy: `vercel deploy --prod` from this folder.
