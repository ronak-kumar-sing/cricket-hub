import { useEffect, useState } from 'react';
import axios from 'axios';

const TEAM_COLORS = {
  'Mumbai Indians': 'bg-blue-600',
  'Chennai Super Kings': 'bg-yellow-500',
  'Royal Challengers Bangalore': 'bg-red-600',
  'Delhi Capitals': 'bg-indigo-600',
  'Kolkata Knight Riders': 'bg-purple-600',
  'Punjab Kings': 'bg-rose-600',
  'Rajasthan Royals': 'bg-pink-600',
  'Sunrisers Hyderabad': 'bg-orange-600',
};

const TEAM_ABBR = {
  'Mumbai Indians': 'MI',
  'Chennai Super Kings': 'CSK',
  'Royal Challengers Bangalore': 'RCB',
  'Delhi Capitals': 'DC',
  'Kolkata Knight Riders': 'KKR',
  'Punjab Kings': 'PBKS',
  'Rajasthan Royals': 'RR',
  'Sunrisers Hyderabad': 'SRH',
};

// Mock data for when no live matches are available
const MOCK_MATCH = {
  status: 'live',
  sportType: 'T20',
  teams: [
    { name: 'Mumbai Indians', _id: 'mock1' },
    { name: 'Chennai Super Kings', _id: 'mock2' }
  ],
  score: {
    team1: { runs: 186, wickets: 4, overs: 18, balls: 3 },
    team2: { runs: 142, wickets: 8, overs: 17, balls: 2 }
  },
  topBatter: { name: 'Rohit Sharma', runs: 78, balls: 52 },
  bestBowler: { name: 'Jasprit Bumrah', wickets: 3, runs: 24 }
};

export default function LiveMatchCard() {
  const [liveMatch, setLiveMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [useMockData, setUseMockData] = useState(false);

  useEffect(() => {
    const fetchLiveMatch = async () => {
      try {
        setLoading(true);

        // Fetch all tournaments (without credentials for public access)
        const tournamentsResponse = await axios.get(
          `${process.env.REACT_APP_BACKEND_URL}/api/tournaments`
        );

        if (!tournamentsResponse.data?.tournaments?.length) {
          // No tournaments found, use mock data
          setUseMockData(true);
          setLiveMatch(MOCK_MATCH);
          setLoading(false);
          return;
        }

        // Find a live tournament or use the first one
        const liveTournament = tournamentsResponse.data.tournaments.find(t => t.status === 'live');
        const tournament = liveTournament || tournamentsResponse.data.tournaments[0];

        // Fetch matches for this tournament
        const matchesResponse = await axios.get(
          `${process.env.REACT_APP_BACKEND_URL}/api/tournament-matches?tournamentId=${tournament.tournament_id || tournament._id}`
        );

        if (matchesResponse.data?.matches?.length > 0) {
          // Find a live match (status: 'live')
          const live = matchesResponse.data.matches.find(m => m.status === 'live');
          const match = live || matchesResponse.data.matches[0];

          setLiveMatch(match);
          setUseMockData(false);
        } else {
          // No matches found, use mock data
          setUseMockData(true);
          setLiveMatch(MOCK_MATCH);
        }
      } catch (err) {
        console.error('Error fetching live match:', err);
        // Fall back to mock data on error
        setUseMockData(true);
        setLiveMatch(MOCK_MATCH);
      } finally {
        setLoading(false);
      }
    };

    fetchLiveMatch();
    // Poll for updates every 10 seconds
    const interval = setInterval(fetchLiveMatch, 10000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="bg-surface/80 rounded-xl p-4 border border-border/50 animate-pulse">
        <div className="h-8 bg-muted rounded mb-4" />
        <div className="h-12 bg-muted rounded" />
      </div>
    );
  }

  if (!liveMatch) {
    return (
      <div className="bg-surface/80 rounded-xl p-4 border border-border/50">
        <div className="text-xs text-muted-foreground">Match Status</div>
        <div className="text-sm text-muted-foreground mt-2">
          No live matches available
        </div>
      </div>
    );
  }

  const team1 = liveMatch.teams[0];
  const team2 = liveMatch.teams[1];
  const scoreTeam1 = liveMatch.score?.team1 || {};
  const scoreTeam2 = liveMatch.score?.team2 || {};

  const team1Abbr = TEAM_ABBR[team1.name] || team1.name.substring(0, 3).toUpperCase();
  const team2Abbr = TEAM_ABBR[team2.name] || team2.name.substring(0, 3).toUpperCase();

  const team1Color = TEAM_COLORS[team1.name] || 'bg-blue-600';
  const team2Color = TEAM_COLORS[team2.name] || 'bg-yellow-500';

  const isLive = liveMatch.status === 'live';
  const overs = scoreTeam1.overs ? `${scoreTeam1.overs}.${scoreTeam1.balls || 0}` : '0.0';

  return (
    <div className="bg-surface/80 rounded-xl p-4 border border-border/50">
      <div className="flex items-center justify-between mb-4">
        <span className="flex items-center gap-2 text-xs font-medium">
          <span className={`w-2 h-2 rounded-full ${isLive ? 'bg-neon-pink' : 'bg-muted-foreground'} ${isLive ? 'pulse-live' : ''}`} />
          <span className={isLive ? 'text-neon-pink' : 'text-muted-foreground'}>
            {isLive ? 'LIVE' : liveMatch.status?.toUpperCase() || 'SCHEDULED'}
          </span>
        </span>
        <span className="text-xs text-muted-foreground">
          {liveMatch.sportType || 'Cricket'} Match
        </span>
      </div>

      <div className="flex items-center justify-between">
        {/* Team 1 */}
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full ${team1Color} flex items-center justify-center text-white font-bold text-sm`}>
            {team1Abbr}
          </div>
          <div>
            <div className="font-medium text-sm">{team1.name}</div>
            <div className="font-mono text-2xl font-bold text-primary">
              {scoreTeam1.runs || 0}/{scoreTeam1.wickets || 0}
            </div>
          </div>
        </div>

        {/* Center Info */}
        <div className="text-center">
          <div className="text-xs text-muted-foreground mb-1">vs</div>
          <div className="text-sm font-medium">{overs} ov</div>
        </div>

        {/* Team 2 */}
        <div className="flex items-center gap-3 flex-row-reverse">
          <div className={`w-10 h-10 rounded-full ${team2Color} flex items-center justify-center text-black font-bold text-sm`}>
            {team2Abbr}
          </div>
          <div className="text-right">
            <div className="font-medium text-sm">{team2.name}</div>
            <div className="font-mono text-2xl font-bold">
              {scoreTeam2.runs || 0}/{scoreTeam2.wickets || 0}
            </div>
          </div>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-border/30">
        <div>
          <div className="text-xs text-muted-foreground mb-1">Top Scorer</div>
          <div className="font-medium text-sm truncate">
            {liveMatch.topBatter?.name || 'N/A'}
          </div>
          <div className="font-mono text-lg font-bold text-primary">
            {liveMatch.topBatter?.runs || 0}* ({liveMatch.topBatter?.balls || 0})
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground mb-1">Best Bowler</div>
          <div className="font-medium text-sm truncate">
            {liveMatch.bestBowler?.name || 'N/A'}
          </div>
          <div className="font-mono text-lg font-bold text-secondary">
            {liveMatch.bestBowler?.wickets || 0}/{liveMatch.bestBowler?.runs || 0}
          </div>
        </div>
      </div>
    </div>
  );
}
