# Paani Alert

## Setup (from the Codestorm folder; back up first, files are replaced)
1. Copy `client/` and `server/` from this zip over yours.
2. Server:  cd server
   npm install express mongoose cors dotenv multer jsonwebtoken
3. Copy `.env.example` to `.env`, fill it in, then: npm run start-dev
4. Client (new terminal):  cd client
   npm install leaflet react-leaflet
   npm run dev

Needs MongoDB (local or Atlas). Open http://localhost:5173

## Demo script
Report a leak (click the map), upvote it, then open Admin and mark it resolved.

## Before deploying
Photos are saved in server/uploads (move to Cloudinary for hosting), and add rate limiting.
