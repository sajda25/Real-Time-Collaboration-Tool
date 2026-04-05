# Real-Time Collaboration Tool

**Company:** Codetech IT Solutions  
**Name:** Sajda Sabnam  
**Intern ID:** CTIS6245  
**Domain:** MERN Stack Web Development  
**Duration:** 8 Weeks  
**Mentor:** Neela Santosh

This project is a full stack real-time collaboration platform built for teams that need fast shared editing, persistent workspaces, and simple room based communication. It combines a synchronized document editor, a shared whiteboard, activity tracking, and account based access in one web application. The backend uses Node.js, Express, Socket.IO, and MongoDB, while the frontend uses vanilla JavaScript, HTML, and CSS for a lightweight and responsive experience.

## Screenshots

![Landing Page](screenshots/landing-page.png)

![Document Editor](screenshots/editor.png)

![Whiteboard](screenshots/whiteboard.png)

## What the Application Does

Users can register, log in, and join collaboration rooms for writing or drawing. Document rooms support live updates, typing indicators, cursor sharing, chat, and save operations. Whiteboard rooms support collaborative sketching, color selection, brush sizing, erasing, undo, clearing, and session replay through stored drawing events. Presence updates show who is active in each room, making teamwork clear and immediate.

## Core Technical Features

- WebSocket based synchronization for low latency collaboration.
- REST APIs for authentication, documents, whiteboards, and analytics.
- JWT based session handling with secure middleware protection.
- MongoDB persistence for users, content state, and activity records.
- Rate limiting, Helmet, CORS, compression, and cookie parsing middleware.
- Static asset serving for dashboard, editor, whiteboard, and auth pages.

## Project Structure Summary

- server.js initializes Express, Socket.IO, middleware, routes, and room logic.
- routes contains API modules for auth, documents, whiteboards, and analytics.
- models contains Mongoose schemas for User, Document, Whiteboard, and Activity.
- public contains client pages, shared styles, and browser JavaScript.
- middleware contains auth verification helpers used by protected endpoints.

## Setup Instructions

1. Install Node.js and MongoDB on your machine.
2. Clone or open this repository in your editor.
3. Install dependencies with npm install.
4. Create a .env file using .env.example values.
5. Ensure MONGODB_URI points to a running MongoDB instance.
6. Start the server with npm start or npm run dev.
7. Open http://localhost:3000 in your browser.

## Environment Variables

Required variables are MONGODB_URI and JWT_SECRET. Optional values include JWT_EXPIRE, PORT, and NODE_ENV. The application can run on the default port 3000 if PORT is not set. For development, local MongoDB is sufficient. For production, use a managed database, a strong secret, HTTPS, and secure cookie policies.

## Collaboration Workflow

Open the landing page, choose editor or whiteboard, enter a room name, and begin collaborating. Other users who join the same room receive updates instantly. Document content and whiteboard data are cached in memory for speed and persisted to MongoDB for durability.

## Security and Reliability Notes

Authentication protects private operations, and middleware reduces common web risks. Activity logging improves traceability for team actions. If database connectivity is unavailable, the app still serves pages and socket interactions, but long term persistence will be limited until MongoDB reconnects.

## Future Improvements

Potential enhancements include operational transform or CRDT conflict handling, richer editor formatting controls, file attachments, per room permissions, audit dashboards, autoscaling deployment, and end to end tests for socket event flows and API contracts.
The interface is optimized for desktop, tablet, and mobile use across browsers.
