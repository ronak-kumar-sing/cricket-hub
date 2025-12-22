# Cricket Hub – Cricket League Management System

## Software Requirements Specification (SRS)

**INT222**
**Advanced Web Development**

**Ronak Kumar Singh**
**12312741**

**Prepared for**
**Continuous Assessment – 3**
**Spring 2025**

---

## TABLE OF CONTENTS

### 1. INTRODUCTION .................................................... 4
   - 1.1 Purpose .............................................................. 4
   - 1.2 Scope ................................................................ 4
   - 1.3 Definitions, Acronyms, and Abbreviations ................ 4
   - 1.4 References ......................................................... 4
   - 1.5 Overview ........................................................... 5

### 2. GENERAL DESCRIPTION ........................................ 5
   - 2.1 Product Perspective ............................................ 5
   - 2.2 Product Functions ............................................... 5
   - 2.3 User Characteristics ............................................ 5
   - 2.4 General Constraints ............................................. 5
   - 2.5 Assumptions and Dependencies ............................. 6

### 3. SPECIFIC REQUIREMENTS ...................................... 6
   - 3.1 External Interface Requirements ............................ 6
      - 3.1.1 User Interfaces ............................................ 6
      - 3.1.2 Hardware Interfaces ..................................... 6
      - 3.1.3 Software Interfaces ...................................... 6
      - 3.1.4 Communication Interfaces ............................. 6
   - 3.2 Functional Requirements ...................................... 6
      - 3.2.1 User Authentication ..................................... 6
      - 3.2.2 Team Management ....................................... 7
      - 3.2.3 Player Management ...................................... 7
      - 3.2.4 Tournament Management ............................... 7
      - 3.2.5 Live Match Scoring ...................................... 7
      - 3.2.6 Real-Time Chat ........................................... 8
      - 3.2.7 Statistics and Leaderboards .......................... 8
      - 3.2.8 AI Predictions ............................................. 8
      - 3.2.9 Administrative Control .................................. 8
   - 3.3 Non-Functional Requirements ............................... 8
      - 3.3.1 Performance ............................................... 8
      - 3.3.2 Reliability .................................................. 8
      - 3.3.3 Availability ................................................. 8
      - 3.3.4 Security ..................................................... 8
      - 3.3.5 Maintainability ............................................ 9
      - 3.3.6 Portability ................................................... 9
   - 3.4 Design Constraints .............................................. 9
   - 3.5 Other Requirements ............................................. 9

### 4. ANALYSIS MODELS ................................................ 9
   - 4.1 Data Flow Diagrams (DFD) .................................. 9

### 5. GITHUB LINK ....................................................... 10

### 6. DEPLOYED LINK .................................................. 10

### 7. VIDEO DEMONSTRATION LINK .............................. 10

### A. APPENDICES ........................................................ 10
   - A.1 Appendix 1 – Data Flow Diagrams ........................ 10
   - A.2 Appendix 2 – Technology Stack Overview .............. 10

---

## 1. INTRODUCTION

### 1.1. Purpose

This Software Requirements Specification (SRS) document defines the functional and non-functional requirements of the Cricket Hub – Cricket League Management System. The document acts as a formal reference that outlines system expectations and serves as a foundation for development, validation, and academic evaluation.

The intended readers of this document include instructors, evaluators, and individuals involved in understanding or reviewing the system requirements.

### 1.2. Scope

Cricket Hub is a browser-based online cricket league management platform designed to support comprehensive tournament management with real-time features. The system enables users to:

- Register and authenticate with role-based access control
- Create and manage cricket teams and player profiles
- Organize tournaments with automated bracket generation
- Conduct live match scoring with real-time updates
- Participate in match-specific chat rooms
- View statistics, leaderboards, and AI-generated predictions
- Administer system-wide settings and user roles

The platform focuses on providing a secure and interactive cricket league management environment. Activities such as physical match officiating, payment processing, and equipment management are beyond the scope of this system.

### 1.3. Definitions, Acronyms, and Abbreviations

| Term | Description |
|------|-------------|
| SRS | Software Requirements Specification |
| UI | User Interface |
| API | Application Programming Interface |
| REST | Representational State Transfer |
| JWT | JSON Web Token |
| Admin | User with full system privileges |
| Manager | User responsible for team and tournament management |
| Spectator | Regular user with viewing privileges |
| DFD | Data Flow Diagram |
| CRUD | Create, Read, Update, Delete |
| Socket.IO | Real-time bidirectional communication library |
| AI | Artificial Intelligence |
| Gemini | Google's Generative AI service |

### 1.4. References

1. IEEE Std 830-1998 – Recommended Practice for Software Requirements Specifications
2. React Official Documentation
3. Node.js Documentation
4. Express.js Documentation
5. MongoDB Documentation
6. Socket.IO Documentation
7. Google Gemini AI Documentation
8. JWT Specification

### 1.5. Overview

This document is structured to first introduce the system and its context, followed by a general description, detailed system requirements, analysis models, and supplementary information such as repository and deployment details.

---

## 2. GENERAL DESCRIPTION

### 2.1. Product Perspective

Cricket Hub is developed as an independent web application following a client–server model. Users access the system through web browsers, while server-side components handle data processing, authentication, and real-time interactions.

The architecture supports scalability and modularity, allowing future extensions without significant redesign.

### 2.2. Product Functions

The major functionalities of the system include:

- User registration and login with JWT authentication
- Role-based access control (Admin, Manager, Spectator)
- Team creation and management
- Player profile management with career statistics
- Tournament creation with bracket generation
- Live match scoring with real-time score broadcasting
- Match-specific real-time chat functionality
- Statistical leaderboards for batting and bowling
- AI-powered player performance predictions
- Administrative supervision and system monitoring
- Match and tournament activity tracking

### 2.3. User Characteristics

The system supports three categories of users:

- **Spectators:** Users who view matches, teams, players, and statistics. Basic web navigation skills are sufficient.

- **Team Managers:** Users responsible for creating and managing teams, players, and organizing tournaments. They require moderate technical familiarity with web applications.

- **Administrators:** Users who manage user accounts, roles, and monitor system operations. They possess advanced system knowledge.

### 2.4. General Constraints

- The application requires a modern web browser with JavaScript enabled
- Continuous internet connectivity is necessary for real-time features
- Development is limited by academic timelines and resource constraints
- The system operates within the selected technology framework (MERN stack)
- Real-time features depend on WebSocket protocol support

### 2.5. Assumptions and Dependencies

- Users will access the system using supported browsers (Chrome, Firefox, Safari, Edge)
- Backend services will remain available during usage
- External libraries and frameworks function as documented
- MongoDB database connectivity is stable
- Google Gemini API key is available for AI prediction features
- The system uses UTC timezone for all date and time operations

---

## 3. SPECIFIC REQUIREMENTS

### 3.1. External Interface Requirements

#### 3.1.1. User Interfaces

- The system shall provide a responsive web interface
- Separate dashboards shall be available for each user role (Admin, Manager, Spectator)
- Visual themes shall be supported for usability and modern aesthetics
- Real-time score updates shall display without page refresh
- Chat interface shall be integrated within match detail pages

#### 3.1.2. Hardware Interfaces

- No specialized hardware interaction is required
- The system operates on standard web servers and database servers
- Users access via standard computing devices (desktop, laptop, tablet, mobile)

#### 3.1.3. Software Interfaces

- The system shall communicate with MongoDB database for data persistence
- Backend shall expose RESTful APIs for frontend consumption
- Google Gemini AI API shall be integrated for prediction features
- Socket.IO library shall enable real-time bidirectional communication
- JWT tokens shall manage authentication and session handling

#### 3.1.4. Communication Interfaces

- Data exchange shall use HTTP/HTTPS protocols
- Real-time updates shall use WebSocket protocol via Socket.IO
- API responses shall follow JSON data format
- CORS policy shall restrict access to authorized frontend origins

---

### 3.2. Functional Requirements

#### 3.2.1. User Authentication

**FR-AUTH-1:** The system shall allow users to register with email, password, name, and role
**FR-AUTH-2:** The system shall authenticate users via login and issue JWT access tokens
**FR-AUTH-3:** The system shall provide an endpoint to retrieve authenticated user profile
**FR-AUTH-4:** The system shall support user logout and session invalidation
**FR-AUTH-5:** The system shall enforce role-based access control using middleware
**FR-AUTH-6:** Invalid authentication attempts shall generate appropriate error messages

#### 3.2.2. Team Management

**FR-TEAM-1:** The system shall allow managers and admins to create teams with unique identifiers
**FR-TEAM-2:** Team information shall include name, short name, logo, colors, home ground, and manager
**FR-TEAM-3:** The system shall allow authorized users to update team details
**FR-TEAM-4:** The system shall allow authorized users to delete teams and associated players
**FR-TEAM-5:** The system shall display all teams with their statistics
**FR-TEAM-6:** Managers shall only manage their assigned teams
**FR-TEAM-7:** Admins shall have unrestricted team management access

#### 3.2.3. Player Management

**FR-PLAYER-1:** The system shall allow managers and admins to create player profiles
**FR-PLAYER-2:** Player information shall include personal details, role, batting/bowling style, and statistics
**FR-PLAYER-3:** The system shall store cumulative statistics including matches, runs, wickets, catches
**FR-PLAYER-4:** The system shall allow authorized users to update player information
**FR-PLAYER-5:** The system shall allow authorized users to delete players
**FR-PLAYER-6:** Players shall be associated with specific teams
**FR-PLAYER-7:** The system shall filter players by team

#### 3.2.4. Tournament Management

**FR-TOURN-1:** The system shall allow managers and admins to create tournaments
**FR-TOURN-2:** Tournament configuration shall include format, overs, dates, and participating teams
**FR-TOURN-3:** The system shall generate match schedules based on tournament format
**FR-TOURN-4:** The system shall support knockout and round-robin tournament formats
**FR-TOURN-5:** The system shall track tournament status (upcoming, live, completed)
**FR-TOURN-6:** The system shall display tournament brackets and standings
**FR-TOURN-7:** The system shall progress winners to next rounds in knockout format

#### 3.2.5. Live Match Scoring

**FR-MATCH-1:** The system shall list live, upcoming, and completed matches
**FR-MATCH-2:** Managers and admins shall be able to start scheduled matches
**FR-MATCH-3:** The system shall capture toss information (winner and decision)
**FR-MATCH-4:** The system shall allow score updates including runs, wickets, overs, and extras
**FR-MATCH-5:** The system shall support innings switching during matches
**FR-MATCH-6:** The system shall allow match completion with winner declaration
**FR-MATCH-7:** Match status shall transition through scheduled → live → completed states
**FR-MATCH-8:** The system shall update team statistics upon match completion
**FR-MATCH-9:** Score updates shall broadcast instantly to all connected viewers

#### 3.2.6. Real-Time Chat

**FR-CHAT-1:** Users shall be able to join match-specific chat rooms
**FR-CHAT-2:** The system shall store chat messages with user information and timestamps
**FR-CHAT-3:** Recent chat messages shall load when users join a match room
**FR-CHAT-4:** New messages shall broadcast instantly to all participants in the room
**FR-CHAT-5:** The system shall display viewer count for each match
**FR-CHAT-6:** Users shall be able to leave chat rooms
**FR-CHAT-7:** Chat messages shall persist in the database

#### 3.2.7. Statistics and Leaderboards

**FR-STATS-1:** The system shall aggregate player statistics from match data
**FR-STATS-2:** The system shall provide batting leaderboards (top run scorers)
**FR-STATS-3:** The system shall provide bowling leaderboards (top wicket takers)
**FR-STATS-4:** The system shall calculate derived statistics (strike rate, economy rate)
**FR-STATS-5:** The system shall display tournament standings with points and net run rate

#### 3.2.8. AI Predictions

**FR-AI-1:** The system shall integrate with Google Gemini AI for predictions
**FR-AI-2:** The system shall generate player performance predictions based on historical data
**FR-AI-3:** The system shall provide match outcome insights
**FR-AI-4:** AI features shall gracefully degrade if API key is unavailable
**FR-AI-5:** Predictions shall use structured player and team statistics as context

#### 3.2.9. Administrative Control

**FR-ADMIN-1:** Administrators shall manage user accounts and roles
**FR-ADMIN-2:** Administrators shall have access to all system features
**FR-ADMIN-3:** The system shall provide health check endpoints for monitoring
**FR-ADMIN-4:** System activity shall be monitorable through administrative tools
**FR-ADMIN-5:** Administrators shall be able to seed initial system data

---

### 3.3. Non-Functional Requirements

#### 3.3.1. Performance

- API responses shall complete within 500ms for 95% of requests under normal load
- Live score updates shall propagate to clients within 1 second
- The system shall handle multiple concurrent users during live matches
- Database queries shall be optimized with appropriate indexing

#### 3.3.2. Reliability

- The system shall operate consistently during active tournaments
- The backend shall handle transient errors gracefully
- Socket.IO shall manage automatic reconnection attempts
- Data integrity shall be maintained during concurrent operations

#### 3.3.3. Availability

- The platform shall be available except during scheduled maintenance
- The system shall target 99% uptime during tournament periods
- Deployment infrastructure shall support automatic recovery

#### 3.3.4. Security

- All protected endpoints shall require valid JWT authentication
- Passwords shall be hashed using bcrypt before storage
- CORS policy shall restrict access to authorized frontend origins
- Role-based middleware shall enforce authorization rules
- Managers shall only modify resources they own
- Sensitive environment variables shall not be exposed to clients
- SQL injection and XSS attacks shall be prevented through input validation

#### 3.3.5. Maintainability

- Codebase shall be modular with separated concerns
- Route handlers shall be organized by domain
- Environment configuration shall be externalized
- Code shall follow consistent naming conventions and style
- The system shall support easy updates and enhancements

#### 3.3.6. Portability

- The application shall function across major web browsers
- The backend shall be deployable on Node.js-compatible platforms
- The system shall support containerized deployment (Docker)
- Database connections shall support both local and cloud MongoDB instances

---

### 3.4. Design Constraints

- Technology stack is constrained to MERN (MongoDB, Express, React, Node.js)
- Development must adhere to academic requirements and timelines
- The system must remain web-based without native mobile applications
- Real-time features require WebSocket protocol support

### 3.5. Other Requirements

- The system shall follow usability and accessibility guidelines
- Documentation shall be maintained for API endpoints
- The codebase shall be version-controlled using Git
- Logging shall be implemented for debugging and monitoring

---

## 4. ANALYSIS MODELS

### 4.1. Data Flow Diagrams (DFD)

#### DFD Level 0 – Context Diagram

Illustrates interactions between external users (Spectator, Manager, Administrator) and the Cricket Hub system.

**External Entities:**
- Spectator: Views matches, teams, players, and participates in chat
- Manager: Creates teams, manages players, conducts live scoring
- Administrator: Manages users, roles, and system configuration

**Central System:**
- Cricket Hub Management System: Processes all user requests, manages data, and broadcasts real-time updates

#### DFD Level 1 – Detailed Diagram

Represents internal processes such as authentication, team/player management, tournament orchestration, live scoring, real-time chat, and statistics generation along with associated data stores.

**Processes:**
1. **User Authentication System**
   - Validates credentials
   - Issues JWT tokens
   - Manages sessions

2. **Team & Player Management**
   - CRUD operations for teams
   - CRUD operations for players
   - Statistics tracking

3. **Tournament Management**
   - Tournament creation
   - Bracket generation
   - Match scheduling

4. **Live Match Scoring**
   - Score updates
   - Innings management
   - Match lifecycle control

5. **Real-Time Broadcasting**
   - WebSocket connections
   - Score update events
   - Chat message distribution

6. **Statistics & AI Engine**
   - Data aggregation
   - Leaderboard generation
   - AI prediction requests

**Data Stores:**
- Users Database
- Teams Database
- Players Database
- Tournaments Database
- Matches Database
- Chat Messages Database
- Predictions Database

**Architecture Diagram:**

```
┌─────────────┐         ┌──────────────────────────────────┐
│   Browser   │◄───────►│      React Frontend (SPA)        │
│  (Client)   │  HTTPS  │   - Auth Context                 │
└─────────────┘         │   - Socket Context               │
                        │   - UI Components                │
                        └──────────┬───────────────────────┘
                                   │ REST API / WebSocket
                                   │
                        ┌──────────▼───────────────────────┐
                        │   Express.js Backend (Node.js)   │
                        │   - Route Handlers               │
                        │   - Authentication Middleware     │
                        │   - Socket.IO Server             │
                        │   - Business Logic               │
                        └──────────┬───────────────────────┘
                                   │
                    ┌──────────────┼──────────────┐
                    │              │              │
         ┌──────────▼─────┐ ┌─────▼──────┐ ┌────▼────────┐
         │    MongoDB     │ │ Socket.IO  │ │  Gemini AI  │
         │   Database     │ │  Rooms     │ │     API     │
         │   Collections  │ │  Events    │ │ (External)  │
         └────────────────┘ └────────────┘ └─────────────┘
```

---

## 5. GITHUB LINK

**Repository URL:** https://github.com/ronak-kumar-sing/cricket-hub

The GitHub repository contains the complete source code for both frontend and backend components, including:
- Backend API implementation (Node.js + Express + MongoDB + Socket.IO)
- Frontend React application with real-time features
- Configuration files and environment setup guides
- Documentation and README files
- API documentation in the backend/DOC folder

---

## 6. DEPLOYED LINK

**Live Application URL:** https://cricket-hub-y63h.vercel.app/

The application is deployed and accessible online:
- Frontend hosted on Vercel
- Backend API and Socket.IO server hosted on Render (or similar service)
- MongoDB database hosted on MongoDB Atlas

Users can register, login, and experience all features including team management, live scoring, real-time chat, and AI predictions.

---

## 7. VIDEO DEMONSTRATION LINK

**Project Demo Video:** [Paste your YouTube/Drive video link here when ready]

The video demonstration should include:
1. Introduction and project overview (30-60 seconds)
2. User registration and authentication demonstration
3. Admin dashboard walkthrough
4. Manager creating team and tournament
5. Live match scoring demonstration
6. Spectator experience with real-time updates
7. Real-time chat functionality
8. Statistics and leaderboards
9. AI prediction features
10. Technical architecture explanation
11. Conclusion and future enhancements

**Recommended Video Length:** 5-8 minutes

---

## A. APPENDICES

### A.1. Appendix 1 – Data Flow Diagrams

Includes Level 0 and Level 1 DFD representations as described in Section 4.1.

### A.2. Appendix 2 – Technology Stack Overview

**Frontend Technologies:**
- React 18.x
- React Router DOM for navigation
- Tailwind CSS for styling
- shadcn/ui component library
- Axios for HTTP requests
- Socket.IO client for real-time features

**Backend Technologies:**
- Node.js (v18+)
- Express.js web framework
- MongoDB with Mongoose ODM
- Socket.IO for WebSocket communication
- JWT for authentication
- bcrypt for password hashing
- Google Generative AI (Gemini) SDK
- CORS middleware
- dotenv for environment configuration

**Development Tools:**
- Git for version control
- npm for package management
- VS Code as IDE
- MongoDB Compass for database management
- Postman for API testing

**Deployment:**
- Frontend: Vercel
- Backend: Render
- Database: MongoDB Atlas

**Database Schema Collections:**
- users: User accounts with roles and authentication data
- sessions: Active user sessions and JWT tokens
- teams: Cricket team information and statistics
- players: Player profiles with career statistics
- tournaments: Tournament configurations and brackets
- tournamentmatches: Individual match data and live scores
- chatmessages: Match-specific chat message history
- predictions: AI-generated predictions and insights

