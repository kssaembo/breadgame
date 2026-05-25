export enum GameStatus {
  SETUP = 'setup',
  PLAYING = 'playing',
  ROUND_ENDED = 'round_ended',
  SHOWING_RESULT = 'showing_result',
  ENDED = 'ended'
}

export enum LandType {
  ABUNDANCE = 'abundance',
  FAMINE = 'famine'
}

export interface Room {
  id: string; // 4-digit room code
  roomCode: string; // duplicate for ease of query
  totalRounds: number;
  roundDuration: number; // in seconds
  currentRound: number; // 1 to totalRounds (0 is setup, -1 is ended)
  status: GameStatus;
  roundEndsAt: number; // epoch ms when round closes
  teacherCode: string; // 4-digit verification code to add extra ticket
  createdAt: number;
  updatedAt: number;
}

export interface Team {
  id: string; // random slug or simple key
  name: string;
  score: number; // number of bread
  tickets: number; // currently remaining tickets
  createdTickets: number; // total tickets allocated to this team so far
}

export interface Vote {
  id: string; // e.g. "round1_teamA"
  round: number;
  teamId: string;
  teamName: string;
  ticketsBet: number;
  land: LandType;
  submittedAt: number;
}

export interface TeamGain {
  teamId: string;
  teamName: string;
  land: LandType | 'none';
  ticketsBet: number;
  breadGained: number;
}

export interface RoundResult {
  round: number;
  abundanceTickets: number;
  famineTickets: number;
  abundanceBread: number;
  famineBread: number;
  abundanceStatus: 'success' | 'bankrupt' | 'empty';
  famineStatus: 'success' | 'bankrupt' | 'empty';
  abundanceRate: number; // bread per ticket
  famineRate: number; // bread per ticket
  teamGains: { [teamId: string]: TeamGain };
  isPublished: boolean;
  updatedAt: number;
}
