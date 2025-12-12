from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Request, Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import httpx
from enum import Enum

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
JWT_SECRET = os.environ.get('JWT_SECRET', 'cricket_league_secret_key')
JWT_ALGORITHM = os.environ.get('JWT_ALGORITHM', 'HS256')
JWT_EXPIRATION_HOURS = int(os.environ.get('JWT_EXPIRATION_HOURS', 24))

# Create the main app
app = FastAPI(title="Cricket League Management System")

# Create routers
api_router = APIRouter(prefix="/api")
auth_router = APIRouter(prefix="/auth", tags=["Authentication"])
teams_router = APIRouter(prefix="/teams", tags=["Teams"])
players_router = APIRouter(prefix="/players", tags=["Players"])
matches_router = APIRouter(prefix="/matches", tags=["Matches"])
stats_router = APIRouter(prefix="/stats", tags=["Statistics"])
admin_router = APIRouter(prefix="/admin", tags=["Admin"])

# ==================== ENUMS ====================
class UserRole(str, Enum):
    ADMIN = "admin"
    MANAGER = "manager"
    PLAYER = "player"
    SPECTATOR = "spectator"

class MatchStatus(str, Enum):
    SCHEDULED = "scheduled"
    LIVE = "live"
    COMPLETED = "completed"
    CANCELLED = "cancelled"

class InningsStatus(str, Enum):
    NOT_STARTED = "not_started"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"

# ==================== MODELS ====================

# User Models
class UserBase(BaseModel):
    email: EmailStr
    name: str
    role: UserRole = UserRole.SPECTATOR
    picture: Optional[str] = None

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: UserRole = UserRole.SPECTATOR

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class User(UserBase):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    team_id: Optional[str] = None
    player_id: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserResponse(BaseModel):
    user_id: str
    email: str
    name: str
    role: UserRole
    picture: Optional[str] = None
    team_id: Optional[str] = None
    player_id: Optional[str] = None

# Team Models
class TeamBase(BaseModel):
    name: str
    short_name: str
    logo_url: Optional[str] = None
    primary_color: str = "#4ade80"
    secondary_color: str = "#18181b"
    home_ground: Optional[str] = None

class TeamCreate(TeamBase):
    pass

class Team(TeamBase):
    model_config = ConfigDict(extra="ignore")
    team_id: str
    manager_id: Optional[str] = None
    matches_played: int = 0
    matches_won: int = 0
    matches_lost: int = 0
    matches_drawn: int = 0
    points: int = 0
    net_run_rate: float = 0.0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Player Models
class PlayerBase(BaseModel):
    name: str
    jersey_number: int
    role: str  # batsman, bowler, all-rounder, wicket-keeper
    batting_style: str  # right-hand, left-hand
    bowling_style: Optional[str] = None
    profile_picture: Optional[str] = None

class PlayerCreate(PlayerBase):
    team_id: str

class Player(PlayerBase):
    model_config = ConfigDict(extra="ignore")
    player_id: str
    team_id: str
    user_id: Optional[str] = None
    # Career Stats
    matches: int = 0
    runs: int = 0
    balls_faced: int = 0
    fours: int = 0
    sixes: int = 0
    highest_score: int = 0
    fifties: int = 0
    hundreds: int = 0
    wickets: int = 0
    balls_bowled: int = 0
    runs_conceded: int = 0
    best_bowling: str = "0/0"
    catches: int = 0
    stumpings: int = 0
    run_outs: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Match Models
class MatchBase(BaseModel):
    team1_id: str
    team2_id: str
    venue: str
    match_date: datetime
    overs: int = 20
    match_type: str = "T20"

class MatchCreate(MatchBase):
    pass

class InningsScore(BaseModel):
    batting_team_id: str
    runs: int = 0
    wickets: int = 0
    overs: float = 0.0
    extras: int = 0
    status: InningsStatus = InningsStatus.NOT_STARTED

class Match(MatchBase):
    model_config = ConfigDict(extra="ignore")
    match_id: str
    status: MatchStatus = MatchStatus.SCHEDULED
    toss_winner: Optional[str] = None
    toss_decision: Optional[str] = None  # bat, bowl
    innings1: Optional[InningsScore] = None
    innings2: Optional[InningsScore] = None
    winner_id: Optional[str] = None
    result_summary: Optional[str] = None
    man_of_match: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

# Player Match Stats
class PlayerMatchStats(BaseModel):
    model_config = ConfigDict(extra="ignore")
    stat_id: str
    match_id: str
    player_id: str
    team_id: str
    # Batting
    runs: int = 0
    balls_faced: int = 0
    fours: int = 0
    sixes: int = 0
    strike_rate: float = 0.0
    not_out: bool = False
    # Bowling
    overs_bowled: float = 0.0
    runs_conceded: int = 0
    wickets: int = 0
    maidens: int = 0
    economy: float = 0.0
    # Fielding
    catches: int = 0
    stumpings: int = 0
    run_outs: int = 0

class UpdateMatchScore(BaseModel):
    innings: int  # 1 or 2
    runs: int
    wickets: int
    overs: float
    extras: int = 0

class EndMatch(BaseModel):
    winner_id: Optional[str] = None
    result_summary: str
    man_of_match: Optional[str] = None

# Auth Token Response
class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

# Session Models
class SessionCreate(BaseModel):
    session_id: str

# ==================== HELPER FUNCTIONS ====================

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_jwt_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def decode_jwt_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ==================== AUTH DEPENDENCIES ====================

async def get_current_user(request: Request) -> dict:
    # Try cookie first
    session_token = request.cookies.get("session_token")
    
    # Then try Authorization header
    if not session_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header.split(" ")[1]
    
    if not session_token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    # Check if it's a JWT token
    try:
        payload = decode_jwt_token(session_token)
        user = await db.users.find_one({"user_id": payload["user_id"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except:
        pass
    
    # Check if it's a session token
    session = await db.user_sessions.find_one({"session_token": session_token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")
    
    # Check expiry
    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")
    
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    
    return user

async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

async def require_manager_or_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") not in [UserRole.ADMIN, UserRole.MANAGER]:
        raise HTTPException(status_code=403, detail="Manager or Admin access required")
    return user

# ==================== AUTH ROUTES ====================

@auth_router.post("/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    # Check if user exists
    existing = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    hashed_pw = hash_password(user_data.password)
    
    user_doc = {
        "user_id": user_id,
        "email": user_data.email,
        "name": user_data.name,
        "password_hash": hashed_pw,
        "role": user_data.role,
        "picture": None,
        "team_id": None,
        "player_id": None,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.users.insert_one(user_doc)
    
    token = create_jwt_token(user_id, user_data.email, user_data.role)
    
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            user_id=user_id,
            email=user_data.email,
            name=user_data.name,
            role=user_data.role,
            picture=None,
            team_id=None,
            player_id=None
        )
    )

@auth_router.post("/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not verify_password(credentials.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_jwt_token(user["user_id"], user["email"], user["role"])
    
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            user_id=user["user_id"],
            email=user["email"],
            name=user["name"],
            role=user["role"],
            picture=user.get("picture"),
            team_id=user.get("team_id"),
            player_id=user.get("player_id")
        )
    )

@auth_router.post("/session")
async def process_oauth_session(session_data: SessionCreate, response: Response):
    """Process OAuth session from Emergent Auth"""
    try:
        async with httpx.AsyncClient() as client_http:
            resp = await client_http.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": session_data.session_id}
            )
            
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session")
            
            oauth_data = resp.json()
            
            # Check if user exists
            existing_user = await db.users.find_one({"email": oauth_data["email"]}, {"_id": 0})
            
            if existing_user:
                user_id = existing_user["user_id"]
                # Update user info
                await db.users.update_one(
                    {"user_id": user_id},
                    {"$set": {
                        "name": oauth_data["name"],
                        "picture": oauth_data.get("picture")
                    }}
                )
                user = existing_user
                user["name"] = oauth_data["name"]
                user["picture"] = oauth_data.get("picture")
            else:
                user_id = f"user_{uuid.uuid4().hex[:12]}"
                user = {
                    "user_id": user_id,
                    "email": oauth_data["email"],
                    "name": oauth_data["name"],
                    "picture": oauth_data.get("picture"),
                    "role": UserRole.SPECTATOR,
                    "team_id": None,
                    "player_id": None,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.users.insert_one(user)
            
            # Create session
            session_token = oauth_data.get("session_token", f"session_{uuid.uuid4().hex}")
            expires_at = datetime.now(timezone.utc) + timedelta(days=7)
            
            await db.user_sessions.insert_one({
                "user_id": user_id,
                "session_token": session_token,
                "expires_at": expires_at.isoformat(),
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            # Set cookie
            response.set_cookie(
                key="session_token",
                value=session_token,
                httponly=True,
                secure=True,
                samesite="none",
                path="/",
                max_age=7*24*60*60
            )
            
            return {
                "user": UserResponse(
                    user_id=user_id,
                    email=user["email"],
                    name=user["name"],
                    role=user.get("role", UserRole.SPECTATOR),
                    picture=user.get("picture"),
                    team_id=user.get("team_id"),
                    player_id=user.get("player_id")
                )
            }
            
    except httpx.RequestError as e:
        raise HTTPException(status_code=500, detail=f"OAuth error: {str(e)}")

@auth_router.get("/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return UserResponse(
        user_id=user["user_id"],
        email=user["email"],
        name=user["name"],
        role=user.get("role", UserRole.SPECTATOR),
        picture=user.get("picture"),
        team_id=user.get("team_id"),
        player_id=user.get("player_id")
    )

@auth_router.post("/logout")
async def logout(request: Request, response: Response):
    session_token = request.cookies.get("session_token")
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie("session_token", path="/", samesite="none", secure=True)
    return {"message": "Logged out successfully"}

# ==================== TEAMS ROUTES ====================

@teams_router.get("", response_model=List[Team])
async def get_teams():
    teams = await db.teams.find({}, {"_id": 0}).to_list(100)
    return teams

@teams_router.get("/{team_id}", response_model=Team)
async def get_team(team_id: str):
    team = await db.teams.find_one({"team_id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    return team

@teams_router.post("", response_model=Team)
async def create_team(team_data: TeamCreate, user: dict = Depends(require_admin)):
    team_id = f"team_{uuid.uuid4().hex[:8]}"
    team_doc = {
        "team_id": team_id,
        **team_data.model_dump(),
        "manager_id": None,
        "matches_played": 0,
        "matches_won": 0,
        "matches_lost": 0,
        "matches_drawn": 0,
        "points": 0,
        "net_run_rate": 0.0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.teams.insert_one(team_doc)
    return team_doc

@teams_router.put("/{team_id}", response_model=Team)
async def update_team(team_id: str, team_data: TeamCreate, user: dict = Depends(require_manager_or_admin)):
    # Check if manager can only update their team
    if user["role"] == UserRole.MANAGER and user.get("team_id") != team_id:
        raise HTTPException(status_code=403, detail="Can only update your own team")
    
    result = await db.teams.update_one(
        {"team_id": team_id},
        {"$set": team_data.model_dump()}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Team not found")
    
    return await db.teams.find_one({"team_id": team_id}, {"_id": 0})

@teams_router.delete("/{team_id}")
async def delete_team(team_id: str, user: dict = Depends(require_admin)):
    result = await db.teams.delete_one({"team_id": team_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Team not found")
    return {"message": "Team deleted successfully"}

@teams_router.get("/{team_id}/players", response_model=List[Player])
async def get_team_players(team_id: str):
    players = await db.players.find({"team_id": team_id}, {"_id": 0}).to_list(100)
    return players

# ==================== PLAYERS ROUTES ====================

@players_router.get("", response_model=List[Player])
async def get_players(team_id: Optional[str] = None):
    query = {"team_id": team_id} if team_id else {}
    players = await db.players.find(query, {"_id": 0}).to_list(500)
    return players

@players_router.get("/{player_id}", response_model=Player)
async def get_player(player_id: str):
    player = await db.players.find_one({"player_id": player_id}, {"_id": 0})
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    return player

@players_router.post("", response_model=Player)
async def create_player(player_data: PlayerCreate, user: dict = Depends(require_manager_or_admin)):
    # Check team exists
    team = await db.teams.find_one({"team_id": player_data.team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    # Check manager permission
    if user["role"] == UserRole.MANAGER and user.get("team_id") != player_data.team_id:
        raise HTTPException(status_code=403, detail="Can only add players to your own team")
    
    player_id = f"player_{uuid.uuid4().hex[:8]}"
    player_doc = {
        "player_id": player_id,
        **player_data.model_dump(),
        "user_id": None,
        "matches": 0,
        "runs": 0,
        "balls_faced": 0,
        "fours": 0,
        "sixes": 0,
        "highest_score": 0,
        "fifties": 0,
        "hundreds": 0,
        "wickets": 0,
        "balls_bowled": 0,
        "runs_conceded": 0,
        "best_bowling": "0/0",
        "catches": 0,
        "stumpings": 0,
        "run_outs": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.players.insert_one(player_doc)
    return player_doc

@players_router.put("/{player_id}", response_model=Player)
async def update_player(player_id: str, player_data: PlayerCreate, user: dict = Depends(require_manager_or_admin)):
    player = await db.players.find_one({"player_id": player_id}, {"_id": 0})
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    
    if user["role"] == UserRole.MANAGER and user.get("team_id") != player["team_id"]:
        raise HTTPException(status_code=403, detail="Can only update players in your own team")
    
    await db.players.update_one(
        {"player_id": player_id},
        {"$set": player_data.model_dump()}
    )
    return await db.players.find_one({"player_id": player_id}, {"_id": 0})

@players_router.delete("/{player_id}")
async def delete_player(player_id: str, user: dict = Depends(require_manager_or_admin)):
    player = await db.players.find_one({"player_id": player_id}, {"_id": 0})
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    
    if user["role"] == UserRole.MANAGER and user.get("team_id") != player["team_id"]:
        raise HTTPException(status_code=403, detail="Can only delete players from your own team")
    
    await db.players.delete_one({"player_id": player_id})
    return {"message": "Player deleted successfully"}

# ==================== MATCHES ROUTES ====================

@matches_router.get("", response_model=List[Match])
async def get_matches(status: Optional[MatchStatus] = None, team_id: Optional[str] = None):
    query = {}
    if status:
        query["status"] = status
    if team_id:
        query["$or"] = [{"team1_id": team_id}, {"team2_id": team_id}]
    
    matches = await db.matches.find(query, {"_id": 0}).sort("match_date", -1).to_list(100)
    return matches

@matches_router.get("/upcoming", response_model=List[Match])
async def get_upcoming_matches():
    now = datetime.now(timezone.utc).isoformat()
    matches = await db.matches.find(
        {"status": MatchStatus.SCHEDULED},
        {"_id": 0}
    ).sort("match_date", 1).to_list(20)
    return matches

@matches_router.get("/live", response_model=List[Match])
async def get_live_matches():
    matches = await db.matches.find(
        {"status": MatchStatus.LIVE},
        {"_id": 0}
    ).to_list(20)
    return matches

@matches_router.get("/{match_id}", response_model=Match)
async def get_match(match_id: str):
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    return match

@matches_router.post("", response_model=Match)
async def create_match(match_data: MatchCreate, user: dict = Depends(require_admin)):
    # Validate teams
    team1 = await db.teams.find_one({"team_id": match_data.team1_id}, {"_id": 0})
    team2 = await db.teams.find_one({"team_id": match_data.team2_id}, {"_id": 0})
    
    if not team1 or not team2:
        raise HTTPException(status_code=404, detail="One or both teams not found")
    
    if match_data.team1_id == match_data.team2_id:
        raise HTTPException(status_code=400, detail="Team cannot play against itself")
    
    # Check for scheduling conflicts
    match_date = match_data.match_date
    conflict = await db.matches.find_one({
        "venue": match_data.venue,
        "match_date": {"$gte": (match_date - timedelta(hours=4)).isoformat(), "$lte": (match_date + timedelta(hours=4)).isoformat()},
        "status": {"$ne": MatchStatus.CANCELLED}
    }, {"_id": 0})
    
    if conflict:
        raise HTTPException(status_code=400, detail="Venue conflict: Another match scheduled at this venue around this time")
    
    match_id = f"match_{uuid.uuid4().hex[:8]}"
    match_doc = {
        "match_id": match_id,
        **match_data.model_dump(),
        "match_date": match_data.match_date.isoformat(),
        "status": MatchStatus.SCHEDULED,
        "toss_winner": None,
        "toss_decision": None,
        "innings1": None,
        "innings2": None,
        "winner_id": None,
        "result_summary": None,
        "man_of_match": None,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.matches.insert_one(match_doc)
    return match_doc

@matches_router.post("/{match_id}/start")
async def start_match(match_id: str, toss_winner: str, toss_decision: str, user: dict = Depends(require_manager_or_admin)):
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    if match["status"] != MatchStatus.SCHEDULED:
        raise HTTPException(status_code=400, detail="Match cannot be started")
    
    batting_first = toss_winner if toss_decision == "bat" else (match["team1_id"] if toss_winner == match["team2_id"] else match["team2_id"])
    
    await db.matches.update_one(
        {"match_id": match_id},
        {"$set": {
            "status": MatchStatus.LIVE,
            "toss_winner": toss_winner,
            "toss_decision": toss_decision,
            "innings1": {
                "batting_team_id": batting_first,
                "runs": 0,
                "wickets": 0,
                "overs": 0.0,
                "extras": 0,
                "status": InningsStatus.IN_PROGRESS
            }
        }}
    )
    
    return {"message": "Match started", "batting_first": batting_first}

@matches_router.put("/{match_id}/score")
async def update_score(match_id: str, score_data: UpdateMatchScore, user: dict = Depends(require_manager_or_admin)):
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    if match["status"] != MatchStatus.LIVE:
        raise HTTPException(status_code=400, detail="Match is not live")
    
    innings_key = f"innings{score_data.innings}"
    
    update_data = {
        f"{innings_key}.runs": score_data.runs,
        f"{innings_key}.wickets": score_data.wickets,
        f"{innings_key}.overs": score_data.overs,
        f"{innings_key}.extras": score_data.extras
    }
    
    await db.matches.update_one({"match_id": match_id}, {"$set": update_data})
    
    updated_match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    return updated_match

@matches_router.post("/{match_id}/switch-innings")
async def switch_innings(match_id: str, user: dict = Depends(require_manager_or_admin)):
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    if not match.get("innings1"):
        raise HTTPException(status_code=400, detail="First innings not started")
    
    batting_team = match["innings1"]["batting_team_id"]
    next_batting = match["team1_id"] if batting_team == match["team2_id"] else match["team2_id"]
    
    await db.matches.update_one(
        {"match_id": match_id},
        {"$set": {
            "innings1.status": InningsStatus.COMPLETED,
            "innings2": {
                "batting_team_id": next_batting,
                "runs": 0,
                "wickets": 0,
                "overs": 0.0,
                "extras": 0,
                "status": InningsStatus.IN_PROGRESS
            }
        }}
    )
    
    return {"message": "Innings switched", "batting_team": next_batting}

@matches_router.post("/{match_id}/end")
async def end_match(match_id: str, end_data: EndMatch, user: dict = Depends(require_manager_or_admin)):
    match = await db.matches.find_one({"match_id": match_id}, {"_id": 0})
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    
    await db.matches.update_one(
        {"match_id": match_id},
        {"$set": {
            "status": MatchStatus.COMPLETED,
            "winner_id": end_data.winner_id,
            "result_summary": end_data.result_summary,
            "man_of_match": end_data.man_of_match,
            "innings1.status": InningsStatus.COMPLETED,
            "innings2.status": InningsStatus.COMPLETED if match.get("innings2") else InningsStatus.NOT_STARTED
        }}
    )
    
    # Update team standings
    if end_data.winner_id:
        loser_id = match["team1_id"] if end_data.winner_id == match["team2_id"] else match["team2_id"]
        
        await db.teams.update_one(
            {"team_id": end_data.winner_id},
            {"$inc": {"matches_played": 1, "matches_won": 1, "points": 2}}
        )
        await db.teams.update_one(
            {"team_id": loser_id},
            {"$inc": {"matches_played": 1, "matches_lost": 1}}
        )
    else:
        # Draw or no result
        await db.teams.update_one(
            {"team_id": match["team1_id"]},
            {"$inc": {"matches_played": 1, "matches_drawn": 1, "points": 1}}
        )
        await db.teams.update_one(
            {"team_id": match["team2_id"]},
            {"$inc": {"matches_played": 1, "matches_drawn": 1, "points": 1}}
        )
    
    return {"message": "Match ended successfully"}

@matches_router.post("/generate-schedule")
async def generate_round_robin_schedule(overs: int = 20, venue: str = "Main Stadium", user: dict = Depends(require_admin)):
    """Generate round-robin schedule for all teams"""
    teams = await db.teams.find({}, {"_id": 0, "team_id": 1, "name": 1}).to_list(100)
    
    if len(teams) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 teams to generate schedule")
    
    team_ids = [t["team_id"] for t in teams]
    n = len(team_ids)
    
    # If odd number of teams, add a bye
    if n % 2 == 1:
        team_ids.append(None)
        n += 1
    
    matches_to_create = []
    start_date = datetime.now(timezone.utc) + timedelta(days=7)
    
    # Round-robin algorithm
    for round_num in range(n - 1):
        for i in range(n // 2):
            team1 = team_ids[i]
            team2 = team_ids[n - 1 - i]
            
            if team1 and team2:
                match_date = start_date + timedelta(days=round_num * 3 + i)
                match_id = f"match_{uuid.uuid4().hex[:8]}"
                
                matches_to_create.append({
                    "match_id": match_id,
                    "team1_id": team1,
                    "team2_id": team2,
                    "venue": venue,
                    "match_date": match_date.isoformat(),
                    "overs": overs,
                    "match_type": "T20" if overs == 20 else "ODI" if overs == 50 else "Custom",
                    "status": MatchStatus.SCHEDULED,
                    "toss_winner": None,
                    "toss_decision": None,
                    "innings1": None,
                    "innings2": None,
                    "winner_id": None,
                    "result_summary": None,
                    "man_of_match": None,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
        
        # Rotate teams (keep first team fixed)
        team_ids = [team_ids[0]] + [team_ids[-1]] + team_ids[1:-1]
    
    if matches_to_create:
        await db.matches.insert_many(matches_to_create)
    
    return {"message": f"Generated {len(matches_to_create)} matches", "matches_count": len(matches_to_create)}

# ==================== STATS ROUTES ====================

@stats_router.get("/leaderboard/batting")
async def get_batting_leaderboard(limit: int = 10):
    players = await db.players.find(
        {"matches": {"$gt": 0}},
        {"_id": 0}
    ).sort("runs", -1).to_list(limit)
    
    result = []
    for p in players:
        avg = p["runs"] / max(p["matches"], 1)
        sr = (p["runs"] / max(p["balls_faced"], 1)) * 100 if p["balls_faced"] > 0 else 0
        result.append({
            "player_id": p["player_id"],
            "name": p["name"],
            "team_id": p["team_id"],
            "matches": p["matches"],
            "runs": p["runs"],
            "average": round(avg, 2),
            "strike_rate": round(sr, 2),
            "highest_score": p["highest_score"],
            "fours": p["fours"],
            "sixes": p["sixes"],
            "fifties": p["fifties"],
            "hundreds": p["hundreds"]
        })
    
    return result

@stats_router.get("/leaderboard/bowling")
async def get_bowling_leaderboard(limit: int = 10):
    players = await db.players.find(
        {"wickets": {"$gt": 0}},
        {"_id": 0}
    ).sort("wickets", -1).to_list(limit)
    
    result = []
    for p in players:
        overs = p["balls_bowled"] / 6 if p["balls_bowled"] > 0 else 0
        economy = p["runs_conceded"] / max(overs, 1) if overs > 0 else 0
        avg = p["runs_conceded"] / max(p["wickets"], 1) if p["wickets"] > 0 else 0
        result.append({
            "player_id": p["player_id"],
            "name": p["name"],
            "team_id": p["team_id"],
            "matches": p["matches"],
            "wickets": p["wickets"],
            "overs": round(overs, 1),
            "runs_conceded": p["runs_conceded"],
            "average": round(avg, 2),
            "economy": round(economy, 2),
            "best_bowling": p["best_bowling"]
        })
    
    return result

@stats_router.get("/standings")
async def get_standings():
    teams = await db.teams.find({}, {"_id": 0}).sort([("points", -1), ("net_run_rate", -1)]).to_list(100)
    
    result = []
    for idx, team in enumerate(teams, 1):
        result.append({
            "position": idx,
            "team_id": team["team_id"],
            "name": team["name"],
            "short_name": team["short_name"],
            "logo_url": team.get("logo_url"),
            "matches_played": team["matches_played"],
            "won": team["matches_won"],
            "lost": team["matches_lost"],
            "drawn": team["matches_drawn"],
            "points": team["points"],
            "nrr": team["net_run_rate"]
        })
    
    return result

@stats_router.get("/player/{player_id}/match-stats")
async def get_player_match_stats(player_id: str):
    stats = await db.player_match_stats.find({"player_id": player_id}, {"_id": 0}).to_list(100)
    return stats

@stats_router.post("/player-match-stats", response_model=PlayerMatchStats)
async def record_player_match_stats(stats: PlayerMatchStats, user: dict = Depends(require_manager_or_admin)):
    stats_doc = stats.model_dump()
    stats_doc["stat_id"] = f"stat_{uuid.uuid4().hex[:8]}"
    
    await db.player_match_stats.insert_one(stats_doc)
    
    # Update player career stats
    player = await db.players.find_one({"player_id": stats.player_id}, {"_id": 0})
    if player:
        updates = {
            "$inc": {
                "runs": stats.runs,
                "balls_faced": stats.balls_faced,
                "fours": stats.fours,
                "sixes": stats.sixes,
                "wickets": stats.wickets,
                "runs_conceded": stats.runs_conceded,
                "catches": stats.catches,
                "stumpings": stats.stumpings,
                "run_outs": stats.run_outs
            }
        }
        
        # Update highest score if needed
        if stats.runs > player.get("highest_score", 0):
            updates["$set"] = {"highest_score": stats.runs}
        
        # Update fifties and hundreds
        if stats.runs >= 100:
            updates["$inc"]["hundreds"] = 1
        elif stats.runs >= 50:
            updates["$inc"]["fifties"] = 1
        
        await db.players.update_one({"player_id": stats.player_id}, updates)
    
    return stats_doc

# ==================== ADMIN ROUTES ====================

@admin_router.get("/users", response_model=List[UserResponse])
async def get_all_users(user: dict = Depends(require_admin)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)
    return [UserResponse(**u) for u in users]

@admin_router.put("/users/{user_id}/role")
async def update_user_role(user_id: str, role: UserRole, team_id: Optional[str] = None, user: dict = Depends(require_admin)):
    update_data = {"role": role}
    if team_id:
        update_data["team_id"] = team_id
    
    result = await db.users.update_one({"user_id": user_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"message": "User role updated successfully"}

@admin_router.delete("/users/{user_id}")
async def delete_user(user_id: str, user: dict = Depends(require_admin)):
    if user["user_id"] == user_id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    
    result = await db.users.delete_one({"user_id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    await db.user_sessions.delete_many({"user_id": user_id})
    return {"message": "User deleted successfully"}

@admin_router.post("/seed-data")
async def seed_sample_data(user: dict = Depends(require_admin)):
    """Seed sample teams, players, and matches for testing"""
    
    # Check if data already exists
    existing_teams = await db.teams.count_documents({})
    if existing_teams > 0:
        return {"message": "Sample data already exists", "teams": existing_teams}
    
    # Sample Teams
    teams_data = [
        {"name": "Mumbai Indians", "short_name": "MI", "primary_color": "#004BA0", "secondary_color": "#D4AF37", "home_ground": "Wankhede Stadium"},
        {"name": "Chennai Super Kings", "short_name": "CSK", "primary_color": "#F9CD05", "secondary_color": "#0081E9", "home_ground": "MA Chidambaram Stadium"},
        {"name": "Royal Challengers", "short_name": "RCB", "primary_color": "#EC1C24", "secondary_color": "#2B2A29", "home_ground": "M. Chinnaswamy Stadium"},
        {"name": "Kolkata Knight Riders", "short_name": "KKR", "primary_color": "#3A225D", "secondary_color": "#B3A123", "home_ground": "Eden Gardens"},
        {"name": "Delhi Capitals", "short_name": "DC", "primary_color": "#0078BC", "secondary_color": "#EF1B23", "home_ground": "Arun Jaitley Stadium"},
        {"name": "Rajasthan Royals", "short_name": "RR", "primary_color": "#EA1A85", "secondary_color": "#254AA5", "home_ground": "Sawai Mansingh Stadium"},
    ]
    
    created_teams = []
    for team in teams_data:
        team_id = f"team_{uuid.uuid4().hex[:8]}"
        team_doc = {
            "team_id": team_id,
            **team,
            "logo_url": f"https://via.placeholder.com/150/{team['primary_color'][1:]}/FFFFFF?text={team['short_name']}",
            "manager_id": None,
            "matches_played": 0,
            "matches_won": 0,
            "matches_lost": 0,
            "matches_drawn": 0,
            "points": 0,
            "net_run_rate": 0.0,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.teams.insert_one(team_doc)
        created_teams.append(team_doc)
    
    # Sample Players (3 per team)
    player_roles = ["batsman", "bowler", "all-rounder"]
    batting_styles = ["right-hand", "left-hand"]
    bowling_styles = ["right-arm fast", "left-arm spin", "right-arm off-spin", "left-arm fast"]
    
    player_names = [
        ["Rohit Sharma", "Jasprit Bumrah", "Hardik Pandya"],
        ["MS Dhoni", "Ravindra Jadeja", "Deepak Chahar"],
        ["Virat Kohli", "Glenn Maxwell", "Mohammed Siraj"],
        ["Shreyas Iyer", "Andre Russell", "Sunil Narine"],
        ["Rishabh Pant", "David Warner", "Axar Patel"],
        ["Sanju Samson", "Jos Buttler", "Yuzvendra Chahal"]
    ]
    
    for idx, team in enumerate(created_teams):
        for i, name in enumerate(player_names[idx]):
            player_id = f"player_{uuid.uuid4().hex[:8]}"
            player_doc = {
                "player_id": player_id,
                "name": name,
                "team_id": team["team_id"],
                "jersey_number": (i + 1) * 7,
                "role": player_roles[i % 3],
                "batting_style": batting_styles[i % 2],
                "bowling_style": bowling_styles[i % 4] if player_roles[i % 3] != "batsman" else None,
                "profile_picture": f"https://via.placeholder.com/200/27272a/4ade80?text={name.split()[0][0]}{name.split()[-1][0]}",
                "user_id": None,
                "matches": 10 + i * 2,
                "runs": 250 + i * 100,
                "balls_faced": 200 + i * 50,
                "fours": 20 + i * 5,
                "sixes": 10 + i * 3,
                "highest_score": 80 + i * 10,
                "fifties": 2 + i,
                "hundreds": 1 if i == 0 else 0,
                "wickets": 5 + i * 3 if player_roles[i % 3] != "batsman" else 0,
                "balls_bowled": 100 + i * 20 if player_roles[i % 3] != "batsman" else 0,
                "runs_conceded": 80 + i * 15 if player_roles[i % 3] != "batsman" else 0,
                "best_bowling": f"{2+i}/25" if player_roles[i % 3] != "batsman" else "0/0",
                "catches": 5 + i,
                "stumpings": 2 if player_roles[i % 3] == "all-rounder" else 0,
                "run_outs": 1 + i,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.players.insert_one(player_doc)
    
    return {"message": "Sample data seeded successfully", "teams_created": len(created_teams), "players_created": len(created_teams) * 3}

# ==================== PUBLIC ROUTES ====================

@api_router.get("/")
async def root():
    return {"message": "Cricket League Management System API", "version": "1.0.0"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# Include routers
api_router.include_router(auth_router)
api_router.include_router(teams_router)
api_router.include_router(players_router)
api_router.include_router(matches_router)
api_router.include_router(stats_router)
api_router.include_router(admin_router)

app.include_router(api_router)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
