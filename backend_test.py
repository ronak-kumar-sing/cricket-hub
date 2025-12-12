import requests
import sys
import json
from datetime import datetime, timezone, timedelta

class CricketLeagueAPITester:
    def __init__(self, base_url="https://teamleague-4.preview.emergentagent.com"):
        self.base_url = base_url
        self.admin_token = None
        self.manager_token = None
        self.player_token = None
        self.spectator_token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []
        self.created_entities = {
            'teams': [],
            'players': [],
            'matches': [],
            'users': []
        }

    def run_test(self, name, method, endpoint, expected_status, data=None, token=None, description=""):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        if description:
            print(f"   Description: {description}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=30)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=30)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return True, response.json() if response.content else {}
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"   Error: {error_detail}")
                except:
                    print(f"   Response: {response.text[:200]}")
                
                self.failed_tests.append({
                    'name': name,
                    'expected': expected_status,
                    'actual': response.status_code,
                    'endpoint': endpoint,
                    'method': method
                })
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            self.failed_tests.append({
                'name': name,
                'error': str(e),
                'endpoint': endpoint,
                'method': method
            })
            return False, {}

    def test_health_check(self):
        """Test basic connectivity"""
        print("\n" + "="*50)
        print("TESTING BASIC CONNECTIVITY")
        print("="*50)
        
        success, _ = self.run_test(
            "Health Check",
            "GET",
            "api/health",
            200,
            description="Check if API is accessible"
        )
        
        success2, _ = self.run_test(
            "API Root",
            "GET", 
            "api/",
            200,
            description="Check API root endpoint"
        )
        
        return success and success2

    def test_user_registration_and_login(self):
        """Test user registration and authentication"""
        print("\n" + "="*50)
        print("TESTING USER REGISTRATION & AUTHENTICATION")
        print("="*50)
        
        timestamp = int(datetime.now().timestamp())
        
        # Test admin user registration
        admin_data = {
            "name": f"Test Admin {timestamp}",
            "email": f"admin.{timestamp}@test.com",
            "password": "TestPass123!",
            "role": "admin"
        }
        
        success, response = self.run_test(
            "Admin Registration",
            "POST",
            "api/auth/register",
            200,
            data=admin_data,
            description="Register admin user"
        )
        
        if success and 'access_token' in response:
            self.admin_token = response['access_token']
            self.created_entities['users'].append(response['user']['user_id'])
            print(f"   Admin token obtained: {self.admin_token[:20]}...")
        
        # Test manager user registration
        manager_data = {
            "name": f"Test Manager {timestamp}",
            "email": f"manager.{timestamp}@test.com", 
            "password": "TestPass123!",
            "role": "manager"
        }
        
        success2, response2 = self.run_test(
            "Manager Registration",
            "POST",
            "api/auth/register",
            200,
            data=manager_data,
            description="Register manager user"
        )
        
        if success2 and 'access_token' in response2:
            self.manager_token = response2['access_token']
            self.created_entities['users'].append(response2['user']['user_id'])
        
        # Test login with admin credentials
        login_data = {
            "email": admin_data["email"],
            "password": admin_data["password"]
        }
        
        success3, login_response = self.run_test(
            "Admin Login",
            "POST",
            "api/auth/login",
            200,
            data=login_data,
            description="Login with admin credentials"
        )
        
        # Test /me endpoint
        success4, me_response = self.run_test(
            "Get Current User",
            "GET",
            "api/auth/me",
            200,
            token=self.admin_token,
            description="Get current user info"
        )
        
        return success and success2 and success3 and success4

    def test_admin_seed_data(self):
        """Test admin seeding sample data"""
        print("\n" + "="*50)
        print("TESTING ADMIN SEED DATA")
        print("="*50)
        
        if not self.admin_token:
            print("❌ Skipping - No admin token available")
            return False
        
        success, response = self.run_test(
            "Seed Sample Data",
            "POST",
            "api/admin/seed-data",
            200,
            token=self.admin_token,
            description="Seed sample teams and players"
        )
        
        return success

    def test_teams_crud(self):
        """Test teams CRUD operations"""
        print("\n" + "="*50)
        print("TESTING TEAMS CRUD OPERATIONS")
        print("="*50)
        
        # Test get all teams
        success1, teams_response = self.run_test(
            "Get All Teams",
            "GET",
            "api/teams",
            200,
            description="Fetch all teams"
        )
        
        if not self.admin_token:
            print("❌ Skipping team creation - No admin token")
            return success1
        
        # Test create team (admin only)
        team_data = {
            "name": f"Test Team {int(datetime.now().timestamp())}",
            "short_name": "TT",
            "primary_color": "#FF5733",
            "secondary_color": "#18181b",
            "home_ground": "Test Stadium"
        }
        
        success2, create_response = self.run_test(
            "Create Team",
            "POST",
            "api/teams",
            200,
            data=team_data,
            token=self.admin_token,
            description="Create new team (admin only)"
        )
        
        team_id = None
        if success2 and 'team_id' in create_response:
            team_id = create_response['team_id']
            self.created_entities['teams'].append(team_id)
        
        # Test get specific team
        success3 = True
        if team_id:
            success3, _ = self.run_test(
                "Get Specific Team",
                "GET",
                f"api/teams/{team_id}",
                200,
                description="Get team by ID"
            )
        
        return success1 and success2 and success3

    def test_players_crud(self):
        """Test players CRUD operations"""
        print("\n" + "="*50)
        print("TESTING PLAYERS CRUD OPERATIONS")
        print("="*50)
        
        # Test get all players
        success1, players_response = self.run_test(
            "Get All Players",
            "GET",
            "api/players",
            200,
            description="Fetch all players"
        )
        
        if not self.admin_token or not self.created_entities['teams']:
            print("❌ Skipping player creation - No admin token or teams")
            return success1
        
        # Test create player (admin/manager only)
        team_id = self.created_entities['teams'][0] if self.created_entities['teams'] else "team_sample"
        
        player_data = {
            "name": f"Test Player {int(datetime.now().timestamp())}",
            "jersey_number": 99,
            "role": "batsman",
            "batting_style": "right-hand",
            "bowling_style": "right-arm fast",
            "team_id": team_id
        }
        
        success2, create_response = self.run_test(
            "Create Player",
            "POST",
            "api/players",
            200,
            data=player_data,
            token=self.admin_token,
            description="Create new player (admin/manager only)"
        )
        
        player_id = None
        if success2 and 'player_id' in create_response:
            player_id = create_response['player_id']
            self.created_entities['players'].append(player_id)
        
        # Test get specific player
        success3 = True
        if player_id:
            success3, _ = self.run_test(
                "Get Specific Player",
                "GET",
                f"api/players/{player_id}",
                200,
                description="Get player by ID"
            )
        
        return success1 and success2 and success3

    def test_matches_crud(self):
        """Test matches CRUD operations"""
        print("\n" + "="*50)
        print("TESTING MATCHES CRUD OPERATIONS")
        print("="*50)
        
        # Test get all matches
        success1, matches_response = self.run_test(
            "Get All Matches",
            "GET",
            "api/matches",
            200,
            description="Fetch all matches"
        )
        
        # Test get upcoming matches
        success2, _ = self.run_test(
            "Get Upcoming Matches",
            "GET",
            "api/matches/upcoming",
            200,
            description="Fetch upcoming matches"
        )
        
        # Test get live matches
        success3, _ = self.run_test(
            "Get Live Matches",
            "GET",
            "api/matches/live",
            200,
            description="Fetch live matches"
        )
        
        if not self.admin_token:
            print("❌ Skipping match creation - No admin token")
            return success1 and success2 and success3
        
        # Get teams for match creation
        teams_success, teams_data = self.run_test(
            "Get Teams for Match",
            "GET",
            "api/teams",
            200,
            description="Get teams for match creation"
        )
        
        if teams_success and len(teams_data) >= 2:
            # Test create match (admin only)
            match_data = {
                "team1_id": teams_data[0]['team_id'],
                "team2_id": teams_data[1]['team_id'],
                "venue": "Test Stadium",
                "match_date": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
                "overs": 20,
                "match_type": "T20"
            }
            
            success4, create_response = self.run_test(
                "Create Match",
                "POST",
                "api/matches",
                200,
                data=match_data,
                token=self.admin_token,
                description="Create new match (admin only)"
            )
            
            if success4 and 'match_id' in create_response:
                self.created_entities['matches'].append(create_response['match_id'])
            
            return success1 and success2 and success3 and success4
        
        return success1 and success2 and success3

    def test_round_robin_schedule(self):
        """Test round-robin schedule generation"""
        print("\n" + "="*50)
        print("TESTING ROUND-ROBIN SCHEDULE GENERATION")
        print("="*50)
        
        if not self.admin_token:
            print("❌ Skipping - No admin token available")
            return False
        
        success, response = self.run_test(
            "Generate Round-Robin Schedule",
            "POST",
            "api/matches/generate-schedule?overs=20&venue=Main Stadium",
            200,
            token=self.admin_token,
            description="Generate round-robin schedule for all teams"
        )
        
        return success

    def test_statistics_endpoints(self):
        """Test statistics and leaderboard endpoints"""
        print("\n" + "="*50)
        print("TESTING STATISTICS & LEADERBOARDS")
        print("="*50)
        
        # Test standings
        success1, _ = self.run_test(
            "Get League Standings",
            "GET",
            "api/stats/standings",
            200,
            description="Fetch league standings"
        )
        
        # Test batting leaderboard
        success2, _ = self.run_test(
            "Get Batting Leaderboard",
            "GET",
            "api/stats/leaderboard/batting?limit=10",
            200,
            description="Fetch batting leaderboard"
        )
        
        # Test bowling leaderboard
        success3, _ = self.run_test(
            "Get Bowling Leaderboard",
            "GET",
            "api/stats/leaderboard/bowling?limit=10",
            200,
            description="Fetch bowling leaderboard"
        )
        
        return success1 and success2 and success3

    def test_admin_user_management(self):
        """Test admin user management endpoints"""
        print("\n" + "="*50)
        print("TESTING ADMIN USER MANAGEMENT")
        print("="*50)
        
        if not self.admin_token:
            print("❌ Skipping - No admin token available")
            return False
        
        # Test get all users
        success1, users_response = self.run_test(
            "Get All Users",
            "GET",
            "api/admin/users",
            200,
            token=self.admin_token,
            description="Fetch all users (admin only)"
        )
        
        return success1

    def test_role_based_access(self):
        """Test role-based access control"""
        print("\n" + "="*50)
        print("TESTING ROLE-BASED ACCESS CONTROL")
        print("="*50)
        
        # Test unauthorized access to admin endpoints
        success1, _ = self.run_test(
            "Unauthorized Admin Access",
            "GET",
            "api/admin/users",
            401,  # Should be unauthorized without token
            description="Test unauthorized access to admin endpoint"
        )
        
        # Test manager access to team creation (should fail)
        if self.manager_token:
            team_data = {
                "name": "Unauthorized Team",
                "short_name": "UT",
                "primary_color": "#FF0000",
                "secondary_color": "#000000"
            }
            
            success2, _ = self.run_test(
                "Manager Team Creation",
                "POST",
                "api/teams",
                403,  # Should be forbidden for manager
                data=team_data,
                token=self.manager_token,
                description="Test manager trying to create team (should fail)"
            )
        else:
            success2 = True  # Skip if no manager token
        
        return success1 and success2

    def run_all_tests(self):
        """Run all test suites"""
        print("🚀 Starting Cricket League API Tests")
        print(f"🎯 Target URL: {self.base_url}")
        print("="*70)
        
        test_results = []
        
        # Run test suites
        test_results.append(("Basic Connectivity", self.test_health_check()))
        test_results.append(("User Registration & Auth", self.test_user_registration_and_login()))
        test_results.append(("Admin Seed Data", self.test_admin_seed_data()))
        test_results.append(("Teams CRUD", self.test_teams_crud()))
        test_results.append(("Players CRUD", self.test_players_crud()))
        test_results.append(("Matches CRUD", self.test_matches_crud()))
        test_results.append(("Round-Robin Schedule", self.test_round_robin_schedule()))
        test_results.append(("Statistics & Leaderboards", self.test_statistics_endpoints()))
        test_results.append(("Admin User Management", self.test_admin_user_management()))
        test_results.append(("Role-Based Access Control", self.test_role_based_access()))
        
        # Print final results
        print("\n" + "="*70)
        print("📊 FINAL TEST RESULTS")
        print("="*70)
        
        for suite_name, suite_result in test_results:
            status = "✅ PASSED" if suite_result else "❌ FAILED"
            print(f"{suite_name:<30} {status}")
        
        print(f"\n📈 Overall: {self.tests_passed}/{self.tests_run} tests passed")
        success_rate = (self.tests_passed / self.tests_run * 100) if self.tests_run > 0 else 0
        print(f"📊 Success Rate: {success_rate:.1f}%")
        
        if self.failed_tests:
            print(f"\n❌ Failed Tests ({len(self.failed_tests)}):")
            for test in self.failed_tests:
                print(f"   • {test['name']}")
                if 'error' in test:
                    print(f"     Error: {test['error']}")
                else:
                    print(f"     Expected: {test['expected']}, Got: {test['actual']}")
        
        print(f"\n🏗️  Created Entities:")
        for entity_type, entities in self.created_entities.items():
            if entities:
                print(f"   {entity_type}: {len(entities)} created")
        
        return self.tests_passed == self.tests_run

def main():
    tester = CricketLeagueAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())