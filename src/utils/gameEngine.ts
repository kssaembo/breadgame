import { Team, Vote, RoundResult, LandType, TeamGain } from '../types';

/**
 * Calculates the resource distribution and bread outcomes for a specific round of the Abundance & Famine game.
 *
 * 1. Total Bread supply = teamsCount - 2 (with safe floor of 1)
 * 2. Abundance land gets ~66% (2/3), Famine gets ~33% (1/3), rounded to integers.
 * 3. Proportional bet analysis:
 *    a) Over-demand (Bankruptcy): If Total Bets on land > Allocated Bread, land goes bankrupt. Bread gained = 0.
 *    b) Supply surplus (Proportional share): If Total Bets <= Allocated Bread, then
 *       Rate = Bread / Total Bets. Each bet gets `Rate * bet` amount of bread (rounded to 1 decimal).
 */
export function calculateRoundResult(
  round: number,
  teams: Team[],
  votes: Vote[]
): RoundResult {
  const activeTeamsCount = teams.length;
  // Total bread supply: teamsCount - 2, safe floor to prevent 0 or negative bread
  const totalBreads = Math.max(1, activeTeamsCount - 2);

  // Abundance Land: 2/3, Famine Land: 1/3 (rounded to nearest integer)
  const abundanceBread = Math.round(totalBreads * (2 / 3));
  const famineBread = Math.max(0, totalBreads - abundanceBread);

  // Filter votes submitted specifically for this round
  const roundVotes = votes.filter(v => v.round === round);
  
  let totalAbundanceTickets = 0;
  let totalFamineTickets = 0;

  roundVotes.forEach(v => {
    if (v.land === LandType.ABUNDANCE) {
      totalAbundanceTickets += v.ticketsBet;
    } else if (v.land === LandType.FAMINE) {
      totalFamineTickets += v.ticketsBet;
    }
  });

  // 1. Calculate Abundance outcomes
  let abundanceStatus: 'success' | 'bankrupt' | 'empty' = 'success';
  let abundanceRate = 0;
  if (totalAbundanceTickets === 0) {
    abundanceStatus = 'empty';
    abundanceRate = 0;
  } else if (totalAbundanceTickets > abundanceBread) {
    abundanceStatus = 'bankrupt';
    abundanceRate = 0;
  } else {
    abundanceStatus = 'success';
    const rawRate = abundanceBread / totalAbundanceTickets;
    abundanceRate = Math.round(rawRate * 10) / 10; // Rounded to 1 decimal place
  }

  // 2. Calculate Famine outcomes
  let famineStatus: 'success' | 'bankrupt' | 'empty' = 'success';
  let famineRate = 0;
  if (totalFamineTickets === 0) {
    famineStatus = 'empty';
    famineRate = 0;
  } else if (totalFamineTickets > famineBread) {
    famineStatus = 'bankrupt';
    famineRate = 0;
  } else {
    famineStatus = 'success';
    const rawRate = famineBread / totalFamineTickets;
    famineRate = Math.round(rawRate * 10) / 10; // Rounded to 1 decimal place
  }

  // 3. Map outcomes to each team
  const teamGains: { [teamId: string]: TeamGain } = {};
  
  // Initialize with fallback zero gains for all participating teams
  teams.forEach(t => {
    teamGains[t.id] = {
      teamId: t.id,
      teamName: t.name,
      land: 'none',
      ticketsBet: 0,
      breadGained: 0
    };
  });

  // Apply actual scores from votes cast
  roundVotes.forEach(v => {
    if (teamGains[v.teamId]) {
      const land = v.land;
      const rate = land === LandType.ABUNDANCE ? abundanceRate : famineRate;
      const isBankrupt = land === LandType.ABUNDANCE 
        ? abundanceStatus === 'bankrupt' 
        : famineStatus === 'bankrupt';
      
      const rawBreadGained = isBankrupt ? 0 : v.ticketsBet * rate;
      const breadGained = Math.round(rawBreadGained * 10) / 10; // Proportional share up to 1 decimal place

      teamGains[v.teamId] = {
        teamId: v.teamId,
        teamName: v.teamName,
        land: land,
        ticketsBet: v.ticketsBet,
        breadGained: breadGained
      };
    }
  });

  return {
    round,
    abundanceTickets: totalAbundanceTickets,
    famineTickets: totalFamineTickets,
    abundanceBread,
    famineBread,
    abundanceStatus,
    famineStatus,
    abundanceRate,
    famineRate,
    teamGains,
    isPublished: false,
    updatedAt: Date.now()
  };
}
