import React, { useState, useEffect, useRef } from 'react';
import { 
  collection, 
  doc, 
  updateDoc, 
  onSnapshot, 
  writeBatch, 
  deleteDoc, 
  getDocs,
  query,
  where
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Room, Team, Vote, RoundResult, GameStatus, LandType } from '../types';
import { calculateRoundResult } from '../utils/gameEngine';
import { 
  Play, 
  Square, 
  Award, 
  RotateCcw, 
  ChevronRight, 
  Plus, 
  Minus, 
  Eye, 
  EyeOff, 
  Key, 
  Download, 
  RefreshCw, 
  Users, 
  Clock, 
  TrendingUp, 
  ShieldCheck, 
  AlertTriangle,
  Trophy
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface TeacherDashboardProps {
  roomCode: string;
  onExit: () => void;
}

export function TeacherDashboard({ roomCode, onExit }: TeacherDashboardProps) {
  const [room, setRoom] = useState<Room | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [results, setResults] = useState<RoundResult[]>([]);
  
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Security modals behavior
  const [showSecurityStep1, setShowSecurityStep1] = useState(false);
  const [showSecurityStep2, setShowSecurityStep2] = useState(false);

  // Results details view behavior
  const [temporaryResult, setTemporaryResult] = useState<RoundResult | null>(null);

  // Fireworks confetti helper
  const [showFireworks, setShowFireworks] = useState(false);

  // Teacher confidential console popup toggle
  const [showTeacherModal, setShowTeacherModal] = useState(false);

  // Real-time Firestore sync
  useEffect(() => {
    // 1. Room snapshot listener
    const roomRef = doc(db, 'rooms', roomCode);
    const unsubRoom = onSnapshot(roomRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as Room;
        setRoom(data);
        
        // Timer calculation
        if (data.status === GameStatus.PLAYING && data.roundEndsAt > 0) {
          const diff = Math.max(0, Math.round((data.roundEndsAt - Date.now()) / 1000));
          setTimeLeft(diff);
          setTimerRunning(true);
        } else {
          setTimerRunning(false);
        }
      }
    }, (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}`));

    // 2. Teams snapshot listener
    const teamsRef = collection(db, 'rooms', roomCode, 'teams');
    const unsubTeams = onSnapshot(teamsRef, (snapshot) => {
      const list: Team[] = [];
      snapshot.forEach(d => {
        list.push(d.data() as Team);
      });
      setTeams(list);
    }, (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}/teams`));

    // 3. Votes snapshot listener
    const votesRef = collection(db, 'rooms', roomCode, 'votes');
    const unsubVotes = onSnapshot(votesRef, (snapshot) => {
      const list: Vote[] = [];
      snapshot.forEach(d => {
        list.push(d.data() as Vote);
      });
      setVotes(list);
    }, (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}/votes`));

    // 4. Results snapshot listener
    const resultsRef = collection(db, 'rooms', roomCode, 'results');
    const unsubResults = onSnapshot(resultsRef, (snapshot) => {
      const list: RoundResult[] = [];
      snapshot.forEach(d => {
        list.push(d.data() as RoundResult);
      });
      setResults(list.sort((a, b) => a.round - b.round));
    }, (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}/results`));

    return () => {
      unsubRoom();
      unsubTeams();
      unsubVotes();
      unsubResults();
    };
  }, [roomCode]);

  // Handle countdown interval
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (timerRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            setTimerRunning(false);
            // Automatically stop the round if timer hits 0
            handleStopRound();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timerRunning, timeLeft]);

  // Turn on fireworks when ending is reached
  useEffect(() => {
    if (room && room.status === GameStatus.ENDED) {
      setShowFireworks(true);
      const timer = setTimeout(() => setShowFireworks(false), 12000);
      return () => clearTimeout(timer);
    }
  }, [room?.status]);

  if (!room) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
        <RefreshCw className="w-12 h-12 text-amber-400 animate-spin mb-4" />
        <p className="text-gray-400">지니어스 게임 정보를 로딩하고 있습니다...</p>
      </div>
    );
  }

  // Count votes submitted for active round
  const currentVotes = votes.filter(v => v.round === room.currentRound);
  const votedTeamIds = new Set(currentVotes.map(v => v.teamId));
  const submittionCount = votedTeamIds.size;
  const isAllVoted = teams.length > 0 && submittionCount === teams.length;

  // [액션 1] 라운드 시작
  const handleStartRound = async () => {
    try {
      const durationSeconds = room.roundDuration;
      const endsAt = Date.now() + durationSeconds * 1000;
      const nextRound = room.currentRound === 0 ? 1 : room.currentRound;

      await updateDoc(doc(db, 'rooms', roomCode), {
        status: GameStatus.PLAYING,
        currentRound: nextRound,
        roundEndsAt: endsAt,
        updatedAt: Date.now()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}`);
    }
  };

  // [액션 2] 라운드 강제 종료 (투표 차단)
  const handleStopRound = async () => {
    try {
      await updateDoc(doc(db, 'rooms', roomCode), {
        status: GameStatus.ROUND_ENDED,
        roundEndsAt: 0,
        updatedAt: Date.now()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}`);
    }
  };

  // [액션 3] 결과 정산 및 임시공개
  const handleSettleAndReveal = async () => {
    // 1. Calculate outcomes based on votes cast
    const outcome = calculateRoundResult(room.currentRound, teams, votes);
    setTemporaryResult(outcome);

    try {
      const batch = writeBatch(db);

      // Save round result doc
      const resultRef = doc(db, 'rooms', roomCode, 'results', room.currentRound.toString());
      batch.set(resultRef, {
        ...outcome,
        isPublished: true
      });

      // Update team scores and token balances atomically 
      teams.forEach(t => {
        const teamGain = outcome.teamGains[t.id];
        let originalTickets = t.tickets;
        let originalScore = t.score;

        // Deduce bet tickets from the active team
        if (teamGain) {
          originalTickets = Math.max(0, originalTickets - teamGain.ticketsBet);
          originalScore += teamGain.breadGained;
        }

        const teamRef = doc(db, 'rooms', roomCode, 'teams', t.id);
        batch.update(teamRef, {
          score: Math.round(originalScore * 10) / 10,
          tickets: originalTickets
        });
      });

      // Advance Room State to showing result display
      const roomRef = doc(db, 'rooms', roomCode);
      batch.update(roomRef, {
        status: GameStatus.SHOWING_RESULT,
        updatedAt: Date.now()
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}/results`);
    }
  };

  // [액션 4] 다음 라운드로 진행
  const handleNextRound = async () => {
    const isGameOver = room.currentRound >= room.totalRounds;

    try {
      const roomRef = doc(db, 'rooms', roomCode);
      if (isGameOver) {
        // Change room status to finished
        await updateDoc(roomRef, {
          status: GameStatus.ENDED,
          currentRound: -1,
          updatedAt: Date.now()
        });
      } else {
        // Prepare next round setup
        const nextRound = room.currentRound + 1;
        const endsAt = Date.now() + room.roundDuration * 1000;

        await updateDoc(roomRef, {
          currentRound: nextRound,
          status: GameStatus.PLAYING,
          roundEndsAt: endsAt,
          updatedAt: Date.now()
        });
        setTemporaryResult(null);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}`);
    }
  };

  // [관리자 마스터키] 특정 팀 빵 개수 수동 +, -
  const handleModifyBread = async (teamId: string, delta: number) => {
    try {
      const team = teams.find(t => t.id === teamId);
      if (!team) return;

      const currentScore = team.score;
      const nextScore = Math.max(0, Math.round((currentScore + delta) * 10) / 10);

      const teamRef = doc(db, 'rooms', roomCode, 'teams', teamId);
      await updateDoc(teamRef, {
        score: nextScore
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}/teams/${teamId}`);
    }
  };

  // [관리자 마스터키] 라운드 강제 롤백 (이전 상태로 되돌리기)
  const handleRollback = async () => {
    if (room.currentRound <= 1) {
      alert("되돌릴 이전 라운드가 존재하지 않습니다.");
      return;
    }

    if (!confirm(`정말 ${room.currentRound} 라운드를 취소하고 ${room.currentRound - 1} 라운드 완료 상태로 롤백하시겠습니까? (팀 빵 개수와 투표 데이터 복구)`)) {
      return;
    }

    try {
      const targetRollbackRound = room.currentRound - 1;
      const batch = writeBatch(db);

      // Find the results of that target round
      const resultsRef = doc(db, 'rooms', roomCode, 'results', targetRollbackRound.toString());
      const resDoc = results.find(r => r.round === targetRollbackRound);

      if (resDoc) {
        // Deduct scores gained in the rollback round to calculate base values
        teams.forEach(t => {
          const gainInRollback = resDoc.teamGains[t.id];
          let originalScore = t.score;
          let originalTickets = t.tickets;

          if (gainInRollback) {
            originalScore = Math.max(0, originalScore - gainInRollback.breadGained);
            originalTickets = originalTickets + gainInRollback.ticketsBet;
          }

          const teamRef = doc(db, 'rooms', roomCode, 'teams', t.id);
          batch.update(teamRef, {
            score: Math.round(originalScore * 10) / 10,
            tickets: originalTickets
          });
        });

        // Delete that round results document
        batch.delete(resultsRef);
      }

      // Also clean up subsequent operations
      const currentResultRef = doc(db, 'rooms', roomCode, 'results', room.currentRound.toString());
      batch.delete(currentResultRef);

      // Delete subsequent votes for the current and rollback round to allow revoting
      // Instead of batch deleting which requires query execution first, we'll update the room state and let them revote
      const roomRef = doc(db, 'rooms', roomCode);
      batch.update(roomRef, {
        currentRound: targetRollbackRound,
        status: GameStatus.ROUND_ENDED, // waiting to show outcome or starting next
        updatedAt: Date.now()
      });

      await batch.commit();
      alert(`성공적으로 ${targetRollbackRound} 라운드 종료 상태로 롤백했습니다.`);
      setTemporaryResult(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}/rollback`);
    }
  };

  // [게임 로그 다운로드] CSV 파일 다운로드 서비스 생성
  const handleDownloadLog = () => {
    let csvContent = "\uFEFF"; // BOM for Korean Excel parsing
    csvContent += "라운드,팀명,선택한 땅,베팅 티켓 수,라운드 획득 빵,누적 최종 점수,해당 땅 배정 빵,해당 땅 총 베팅 티켓,티켓당 빵 배정비율\n";

    // Reconstruct round-by-round historical steps
    results.forEach(res => {
      teams.forEach(t => {
        const gain = res.teamGains[t.id];
        if (gain) {
          const translatedLand = gain.land === 'abundance' ? "풍요" : gain.land === 'famine' ? "기근" : "미투표";
          const assignedBread = gain.land === 'abundance' ? res.abundanceBread : gain.land === 'famine' ? res.famineBread : 0;
          const totalTickets = gain.land === 'abundance' ? res.abundanceTickets : gain.land === 'famine' ? res.famineTickets : 0;
          const rate = gain.land === 'abundance' ? (res.abundanceStatus === 'bankrupt' ? 0 : res.abundanceRate) : gain.land === 'famine' ? (res.famineStatus === 'bankrupt' ? 0 : res.famineRate) : 0;
          
          csvContent += `${res.round},${t.name},${translatedLand},${gain.ticketsBet},${gain.breadGained},${t.score},${assignedBread},${totalTickets},${rate}\n`;
        }
      });
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Abundance_Famine_Room_${roomCode}_Log.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Formatting utility
  const formatTime = (secondsCount: number) => {
    const m = Math.floor(secondsCount / 60);
    const s = secondsCount % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Sorted teams by score
  const rankTeams = [...teams].sort((a, b) => b.score - a.score);
  const highestScore = rankTeams.length > 0 ? rankTeams[0].score : 0;
  const winners = rankTeams.filter(t => t.score === highestScore && t.score > 0);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-6" id="teacher-dashboard">
      
      {/* Background Celebrate Sparkles */}
      {showFireworks && (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
          <div className="absolute inset-0 bg-amber-500/10 mix-blend-color-dodge animate-pulse" />
          {[...Array(40)].map((_, i) => (
            <div 
              key={i} 
              className="absolute w-2 h-2 rounded-full hidden md:block"
              style={{
                backgroundColor: ['#D4AF37', '#FFDF00', '#10B981', '#3B82F6'][i % 4],
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animation: `ping ${1 + Math.random() * 3}s cubic-bezier(0, 0, 0.2, 1) infinite`,
                transform: `scale(${0.5 + Math.random()})`
              }}
            />
          ))}
        </div>
      )}

      {/* Arena Title Bar */}
      <div className="flex flex-col md:flex-row justify-between items-center bg-white border border-slate-200 px-6 py-4 rounded-2xl gap-4 shadow-sm text-slate-800">
        <div className="flex items-center gap-4">
          <div className="bg-amber-100 border border-amber-200 p-2.5 rounded-xl">
            <TrendingUp className="w-5 h-5 text-amber-700" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold bg-amber-100 border border-amber-200 text-amber-800 px-2 py-0.5 rounded">
                ROOM {roomCode}
              </span>
              <span className="text-xs font-mono text-slate-400">
                수정: {new Date(room.updatedAt).toLocaleTimeString()}
              </span>
            </div>
            <h1 className="text-xl font-black text-slate-800 tracking-tight">풍요와 기근 실시간 중계 대시보드</h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-center">
          <button
            onClick={onExit}
            className="px-4 py-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold rounded-xl text-sm transition-all shadow-sm"
          >
            대기실 퇴장
          </button>
        </div>
      </div>

      {/* Main Panel Routing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6">
        
        {/* Left Side: Game Controller (7 columns) */}
        <div className="lg:col-span-7 flex flex-col gap-6">

          {/* PLAYING STATE DISPLAY OR SETTING UP */}
          {room.status === GameStatus.SETUP ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm text-center relative overflow-hidden flex flex-col items-center">
              <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl animate-pulse" />
              <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mb-4 border border-amber-100">
                <Users className="w-8 h-8 text-amber-600" />
              </div>
              <h2 className="text-2xl font-bold text-slate-800 mb-2">학생 단말기 접속 대기 중</h2>
              <p className="text-slate-500 text-sm max-w-sm mb-6 leading-relaxed">
                현재 <span className="text-amber-600 font-bold font-mono text-base">{teams.length}</span>개 팀이 접선 완료했습니다. 학생들이 모두 등재되어 준비가 완료되면 1라운드를 가동하십시오.
              </p>

              <button
                onClick={handleStartRound}
                disabled={teams.length < 2}
                className="px-8 py-4 bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 text-white font-extrabold text-lg rounded-xl flex items-center gap-2 transition-all shadow-md disabled:opacity-40"
              >
                <Play className="fill-white w-5 h-5 text-white" />
                지니어스 게임 1라운드 개시
              </button>
              {teams.length < 2 && (
                <p className="text-red-500 text-xs mt-3 flex items-center gap-1.5 font-mono font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5" /> 원활한 경기 진행을 위해 최소 2팀 이상 입장해주어야 합니다.
                </p>
              )}
            </div>
          ) : room.status === GameStatus.PLAYING ? (
            /* ACTIVE COUNTDOWN SCREEN: BRIGHT THEMED */
            <div className="bg-white border-2 border-amber-300 rounded-2xl p-10 shadow-md text-center relative overflow-hidden">
              <div className="absolute -top-10 -right-10 w-40 h-40 bg-amber-500/5 rounded-full blur-3xl" />
              <span className="text-amber-700 font-mono tracking-widest text-xs uppercase px-3 py-1 bg-amber-50 border border-amber-200 rounded-full font-bold">
                ROUND {room.currentRound} IN PROGRESS
              </span>

              {/* Countdown Board */}
              <div className="my-8">
                <div className="text-7xl md:text-8xl font-mono font-black text-slate-800 tracking-tight flex items-center justify-center gap-3">
                  <Clock className="w-14 h-14 text-amber-600 animate-pulse" />
                  <span>{formatTime(timeLeft)}</span>
                </div>
                <div className="w-48 h-1.5 bg-slate-100 mx-auto mt-4 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-amber-500 transition-all duration-1000"
                    style={{ width: `${Math.min(100, (timeLeft / room.roundDuration) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Secret Submissions Status Counter */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl py-6 px-8 max-w-md mx-auto mb-8">
                <span className="text-slate-505 text-sm font-semibold block mb-2">실시간 베팅 제출 현황</span>
                <div className="flex justify-center items-baseline gap-2">
                  <span className={`text-4xl md:text-5xl font-extrabold font-mono transition-colors ${isAllVoted ? 'text-emerald-600' : 'text-amber-605 animate-pulse'}`}>
                    {submittionCount}
                  </span>
                  <span className="text-slate-300 text-lg">/</span>
                  <span className="text-slate-600 text-2xl font-mono font-bold">
                    {teams.length}개 팀 완료
                  </span>
                </div>

                {/* Submittion Progress Grid indicator */}
                <div className="grid grid-cols-4 md:grid-cols-6 gap-2 mt-4">
                  {teams.map(t => {
                    const hasVoted = votedTeamIds.has(t.id);
                    return (
                      <div 
                        key={t.id} 
                        className={`text-[10px] font-bold py-1 px-1.5 rounded text-center transition-all ${
                          hasVoted 
                            ? 'bg-emerald-50 border border-emerald-300 text-emerald-700' 
                            : 'bg-slate-100 border border-slate-200 text-slate-400'
                        }`}
                        title={t.name}
                      >
                        {t.name.slice(0, 6)}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Button Flow Trigger */}
              <button
                onClick={handleStopRound}
                className="px-8 py-3 bg-red-650 hover:bg-red-700 text-white font-extrabold rounded-xl flex items-center justify-center gap-2 mx-auto transition-all shadow-md hover:scale-105"
              >
                <Square className="w-4 h-4 fill-white" />
                라운드 투표 마감
              </button>
            </div>
          ) : room.status === GameStatus.ROUND_ENDED ? (
            /* ROUND ENDED: WAITING TO CALC SHOW RESULTS */
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center flex flex-col items-center justify-center shadow-sm">
              <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center text-amber-700 font-bold mb-4 border border-amber-200 animate-bounce">
                {room.currentRound}R
              </div>
              <h2 className="text-2xl font-bold text-slate-800 mb-2">{room.currentRound} 라운드 투표 마감 완료</h2>
              <p className="text-slate-500 text-sm max-w-sm mb-6">
                투표가 무사히 봉인 종료되었습니다. [결과 공개] 버튼을 누르면 자원 분배 정산이 가동되며 학생 화면에 동시에 표시됩니다.
              </p>

              <button
                onClick={handleSettleAndReveal}
                className="px-8 py-4 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-white font-extrabold text-lg rounded-xl flex items-center gap-2 transition-all shadow-md animate-pulse"
              >
                <Award className="w-5 h-5 text-white" />
                풍요와 기근 결과 공개
              </button>
            </div>
          ) : room.status === GameStatus.SHOWING_RESULT ? (
            /* BRIGHT RESULT SHOWING SCREEN - VISUAL BREAD MULTIPLIER REPRESENTATION */
            <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 relative shadow-sm">
              <span className="absolute top-4 right-4 text-xs font-mono text-slate-400 font-bold uppercase">Settled</span>
              <h2 className="text-2xl font-bold text-slate-850 mb-6 flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-emerald-600" />
                {room.currentRound}라운드 자원 정산 결과
              </h2>

              {/* Lands Proportional Allocation Display Grid (No bread per ticket) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                
                {/* Abundance Card */}
                <div className={`p-5 rounded-2xl border ${
                  temporaryResult?.abundanceStatus === 'bankrupt' 
                    ? 'bg-red-50/50 border-red-200' 
                    : temporaryResult?.abundanceStatus === 'empty' 
                    ? 'bg-slate-50 border-slate-200' 
                    : 'bg-emerald-50/40 border-emerald-250'
                }`}>
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-sm font-black text-slate-700">풍요의 땅 (Abundance🌾)</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-black ${
                      temporaryResult?.abundanceStatus === 'bankrupt' 
                        ? 'bg-red-100 text-red-700 border border-red-200' 
                        : temporaryResult?.abundanceStatus === 'empty' 
                        ? 'bg-slate-200 text-slate-500' 
                        : 'bg-emerald-105 bg-emerald-100 text-emerald-700 border border-emerald-200'
                    }`}>
                      {temporaryResult?.abundanceStatus === 'bankrupt' ? '파산 💥' : temporaryResult?.abundanceStatus === 'empty' ? '투표 없음' : '성공 🎉'}
                    </span>
                  </div>

                  {/* Visual Bread Illustration Box */}
                  <div className="bg-white border border-slate-150 p-4 rounded-xl flex flex-col justify-center items-center text-center mb-4 min-h-[90px]">
                    <span className="text-xxs tracking-wider uppercase font-mono font-bold text-slate-400 block mb-1">배정된 빵 시각화</span>
                    
                    <div className="flex flex-wrap gap-1 justify-center max-h-[85px] overflow-y-auto mb-2 p-1.5 bg-amber-50/40 rounded-lg w-full">
                      {temporaryResult && temporaryResult.abundanceBread > 0 ? (
                        Array.from({ length: temporaryResult.abundanceBread }).map((_, idx) => (
                          <span key={idx} className="text-3xl filter drop-shadow animate-fade-in" title="빵">🍞</span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">배정된 빵 그림이 없습니다</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center mt-3">
                    <div>
                      <span className="text-[10px] text-slate-450 block font-bold">배정된 빵</span>
                      <span className="text-lg font-black font-mono text-amber-705">{temporaryResult?.abundanceBread}개</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-450 block font-bold">총 베팅 티켓</span>
                      <span className="text-lg font-black font-mono text-blue-600">{temporaryResult?.abundanceTickets}장</span>
                    </div>
                  </div>
                </div>

                {/* Famine Card */}
                <div className={`p-5 rounded-2xl border ${
                  temporaryResult?.famineStatus === 'bankrupt' 
                    ? 'bg-red-50/50 border-red-200' 
                    : temporaryResult?.famineStatus === 'empty' 
                    ? 'bg-slate-50 border-slate-200' 
                    : 'bg-emerald-50/40 border-emerald-250'
                }`}>
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-sm font-black text-slate-700">기근의 땅 (Famine🪵)</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-black ${
                      temporaryResult?.famineStatus === 'bankrupt' 
                        ? 'bg-red-100 text-red-700 border border-red-200' 
                        : temporaryResult?.famineStatus === 'empty' 
                        ? 'bg-slate-200 text-slate-500' 
                        : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                    }`}>
                      {temporaryResult?.famineStatus === 'bankrupt' ? '파산 💥' : temporaryResult?.famineStatus === 'empty' ? '투표 없음' : '성공 🎉'}
                    </span>
                  </div>

                  {/* Visual Bread Illustration Box */}
                  <div className="bg-white border border-slate-150 p-4 rounded-xl flex flex-col justify-center items-center text-center mb-4 min-h-[90px]">
                    <span className="text-xxs tracking-wider uppercase font-mono font-bold text-slate-400 block mb-1 font-bold">배정된 빵 시각화</span>
                    
                    <div className="flex flex-wrap gap-1 justify-center max-h-[85px] overflow-y-auto mb-2 p-1.5 bg-amber-50/40 rounded-lg w-full">
                      {temporaryResult && temporaryResult.famineBread > 0 ? (
                        Array.from({ length: temporaryResult.famineBread }).map((_, idx) => (
                          <span key={idx} className="text-3xl filter drop-shadow animate-fade-in" title="빵">🍞</span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">배정된 빵 그림이 없습니다</span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center mt-3">
                    <div>
                      <span className="text-[10px] text-slate-450 block font-bold">배정된 빵</span>
                      <span className="text-lg font-black font-mono text-amber-705">{temporaryResult?.famineBread}개</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-450 block font-bold">총 베팅 티켓</span>
                      <span className="text-lg font-black font-mono text-blue-600">{temporaryResult?.famineTickets}장</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* PUBLIC INFO CALLOUT CARD */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center text-xs text-amber-800 font-medium mb-6">
                ※ 학생 단말기의 투표 결과는 보증 수호를 위해 정밀 집계되어 암호화 처리됩니다. 전체적인 상세 베팅 분할 세역은 아래의 '교사용 페이지' 팝업에서 확인 가능합니다.
              </div>

              {/* Footer controller to proceed or roll back */}
              <div className="flex gap-4">
                <button
                  onClick={handleNextRound}
                  className="flex-1 px-6 py-4 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-650 hover:to-yellow-700 text-white font-extrabold text-[15px] rounded-xl flex items-center justify-center gap-2 transition-all shadow-md"
                >
                  {room.currentRound >= room.totalRounds ? '게임 최종 종료 (Rankings Podium)' : `${room.currentRound + 1}라운드 개시`}
                  <ChevronRight className="w-5 h-5 text-white" />
                </button>
                <button
                  onClick={handleRollback}
                  title="이전 라운드로 되돌리기 (Rollback)"
                  className="px-4 py-4 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 rounded-xl text-sm transition-all shadow-sm"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
              </div>
            </div>
          ) : (
            /* GAME ENDED: COGNITIVE FINAL WINNER PRODUCER SHOWCASE */
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center relative overflow-hidden flex flex-col items-center shadow-md">
              <div className="absolute inset-0 bg-gradient-to-b from-amber-500/5 to-transparent pointer-events-none" />
              
              <div className="w-20 h-20 bg-amber-50 border-2 border-amber-300 rounded-full flex items-center justify-center mb-6 animate-bounce shadow-sm">
                <Trophy className="w-10 h-10 text-amber-650" />
              </div>

              <span className="text-xs font-mono tracking-widest bg-amber-100 text-amber-800 border border-amber-200 px-3 py-1 rounded-full uppercase mb-2 font-bold">
                The Genius Final Victory
              </span>

              {winners.length > 0 ? (
                <div className="mb-8">
                  <h2 className="text-4xl md:text-5xl font-black text-slate-800 tracking-tight mb-4 font-display">
                    👑 {winners.map(w => w.name).join(' & ')}
                  </h2>
                  <p className="text-slate-500 text-sm max-w-sm mx-auto leading-relaxed">
                    최종 점수 <span className="text-amber-700 font-black font-mono text-xl">{winners[0].score}</span>개의 빵을 최종 적중·확보해 내어 두뇌 서바이벌의 영예로운 우승 팀이 되었습니다!
                  </p>
                </div>
              ) : (
                <p className="text-slate-500 text-sm mb-8">게임이 평화적으로 정산 마감되었습니다.</p>
              )}

              {/* End Screen Interactions */}
              <div className="flex flex-col sm:flex-row gap-3 w-full max-w-md">
                <button
                  onClick={handleDownloadLog}
                  className="flex-1 py-3.5 px-5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-800 rounded-xl transition-all flex items-center justify-center gap-2 font-bold font-mono text-sm shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  게임 로그 다운로드 (.CSV)
                </button>
                <button
                  onClick={onExit}
                  className="flex-1 py-3.5 px-5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-xl transition-all text-sm shadow-sm"
                >
                  메인 대기실로 회귀
                </button>
              </div>
            </div>
          )}

          {/* PUBLIC CRONHISTORICAL ROUND LEDGER */}
          {results.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <h3 className="text-xs font-bold text-slate-450 mb-4 font-mono">ROUND HISTORIES (과거 라운드 추이)</h3>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {results.map(r => (
                  <div key={r.round} className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col justify-between items-center text-center">
                    <span className="text-[10px] text-slate-400 font-mono block font-bold">ROUND {r.round}</span>
                    <div className="flex flex-col my-1.5 gap-0.5">
                      <span className={`text-[9px] rounded px-1.5 py-0.2 ${r.abundanceStatus === 'bankrupt' ? 'text-red-700 border border-red-200 bg-red-50' : 'text-emerald-700 bg-emerald-50 border border-emerald-200'}`}>
                        풍요 {r.abundanceStatus === 'bankrupt' ? '파산' : `${r.abundanceRate}X`}
                      </span>
                      <span className={`text-[9px] rounded px-1.5 py-0.2 ${r.famineStatus === 'bankrupt' ? 'text-red-700 border border-red-200 bg-red-50' : 'text-emerald-700 bg-emerald-50 border border-emerald-200'}`}>
                        기근 {r.famineStatus === 'bankrupt' ? '파산' : `${r.famineRate}X`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Right Side: Scoreboard & Master Key System (5 columns) */}
        <div className="lg:col-span-5 flex flex-col gap-6">

          {/* ACTIVE PARTICIPATING TEAMS - STATIC CONFIDENTIAL MODE (DO NOT REVEAL POINTS IN SCREEN!) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm relative">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4 border-b border-slate-100 pb-3">
              <Users className="w-5 h-5 text-amber-600" />
              참여 모둠 명단 (Live Teams)
            </h2>

            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {teams.length === 0 ? (
                <p className="text-center text-slate-400 text-xs py-8">학생 단말기로 아직 아무도 접속하지 않았습니다.</p>
              ) : (
                teams.map((t, index) => (
                  <div 
                    key={t.id} 
                    className="p-3 bg-slate-50 border border-slate-150 rounded-xl flex justify-between items-center transition-all shadow-xxs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-5 h-5 rounded bg-amber-50 border border-amber-200 flex items-center justify-center font-mono text-[10px] font-bold text-amber-700">
                        {index + 1}
                      </div>
                      <span className="font-bold text-sm text-slate-700">{t.name}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-[10px] text-slate-400 uppercase font-mono font-black">Online</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Quick Helper explanation */}
            <p className="text-[10px] text-slate-400 mt-4 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200 font-mono">
              ★ 학생들의 전략 보호와 공정한 빵 수집 긴장감을 유도하기 위해 메인 공개 스크린에서는 각 모둠의 보유 점수 및 투표 전산 세역이 완전히 비공개됩니다.
            </p>
          </div>

          {/* ACCESS SECURE MASTER-ONLY PRIVATE POPUP HANDLER */}
          <div className="bg-slate-900 border border-slate-800 text-white rounded-2xl p-6 relative overflow-hidden shadow-md">
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl pointer-events-none animate-pulse" />
            <h3 className="text-sm font-bold text-amber-350 block uppercase tracking-wider font-mono mb-2">💡 TEACHER OPERATIONS</h3>
            <p className="text-xs text-slate-400 mb-5 leading-relaxed">
              모둠 실시간 투표 세부 현황 열람, 마스터 정밀 스코어 플러스/마이너스 조정은 교사 전용 개인 모달 도구를 사용하여 조작하십시오.
            </p>

            <div className="flex flex-col gap-2">
              <button
                onClick={() => setShowTeacherModal(true)}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-slate-900 font-black text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5"
              >
                🔒 교사용 비밀 관리자 페이지 (Teacher Page)
              </button>
              
              <button
                onClick={handleDownloadLog}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-750 text-slate-300 font-mono text-xs rounded-lg transition-all"
              >
                📥 게임 로그 다운로드 (.CSV)
              </button>
            </div>
          </div>

          {/* Quick Guide Panel */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-xs text-slate-500 font-mono space-y-2">
            <span className="text-amber-800 font-bold block uppercase tracking-wider text-[10px]">게임 기본 원칙 안내</span>
            <p>1. 라운드의 빵 개수(빵 배정량)는 매 라운드 자동 계산됩니다 (공식: <strong>팀 수 - 2</strong>).</p>
            <p>2. 풍요의 땅에 2/3, 기근의 땅에 1/3 비율로 빵이 배분됩니다.</p>
            <p>3. 특정 땅에 베팅된 총 티켓 수가 배정 빵보다 많으면 파산(Bankrupt) 처리되어 해당 땅에 선적한 모든 팀이 0개를 얻습니다!</p>
          </div>

        </div>

      </div>

      {/* ----------------- TEACHER EXCLUSIVE MANAGE POPUP MODAL (교사용 페이지) ----------------- */}
      <AnimatePresence>
        {showTeacherModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-250 w-full max-w-5xl rounded-3xl p-6 md:p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            >
              
              {/* Close Button */}
              <button 
                onClick={() => setShowTeacherModal(false)}
                className="absolute top-4 right-4 p-2 bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 rounded-full transition-all"
                title="닫기"
              >
                ✕
              </button>

              <div className="border-b border-slate-150 pb-4 mb-6">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-200/50 px-2.5 py-0.5 rounded">
                    PRIVILEGED ADMIN CONSOLE
                  </span>
                </div>
                <h3 className="text-xl font-black text-slate-800 mt-1 flex items-center gap-1.5">
                  🛡️ 교사용 비밀 실시간 점수판 & 세부 정산서
                </h3>
                <p className="text-xs text-slate-450 mt-1">
                  선생님 단말기에서만 단독 열람하는 프라이빗 보안 콘솔입니다. 학생들에게는 노출되지 않습니다.
                </p>
              </div>

              {/* Popup Grid Column split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Scoreboard and Override Keys (Column 6) */}
                <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-slate-150 pb-6 lg:pb-0 lg:pr-6">
                  <h4 className="text-sm font-black text-slate-800 mb-3 flex items-center gap-1.5 uppercase font-mono">
                    📊 모둠 실시간 순위 및 점수 (Scoreboard)
                  </h4>
                  <p className="text-xxs text-slate-400 mb-4">현재까지 집계된 모둠 최종 획득 빵 및 티켓 목록입니다.</p>

                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {rankTeams.map((team, index) => {
                      const isWinnerPos = index === 0 && team.score > 0;
                      return (
                        <div 
                          key={team.id} 
                          className={`p-3 rounded-2xl border flex justify-between items-center transition-all ${
                            isWinnerPos 
                              ? 'bg-amber-50/70 border-amber-300 shadow-sm' 
                              : 'bg-slate-50 border-slate-150'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] font-bold ${
                              index === 0 ? 'bg-amber-500 text-white' : index === 1 ? 'bg-slate-300 text-slate-800' : 'bg-slate-200 text-slate-500'
                            }`}>
                              {index + 1}
                            </span>
                            <div>
                              <span className="font-extrabold text-sm block text-slate-800">{team.name}</span>
                              <span className="text-[10px] text-slate-500">
                                투표권: <strong className="text-blue-600 font-mono font-bold">{team.tickets}</strong>장 남음
                              </span>
                            </div>
                          </div>

                          {/* Scores & Modifier Override control buttons */}
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <span className="text-[9px] text-slate-400 block uppercase font-mono">총 보유 빵</span>
                              <span className="text-lg font-black font-mono text-slate-800">
                                {team.score} <span className="text-xs font-normal text-slate-550">개</span>
                              </span>
                            </div>

                            <div className="flex flex-col gap-1 border-l border-slate-200 pl-2.5">
                              <button
                                onClick={() => handleModifyBread(team.id, 1)}
                                title="수동 빵 추가 (+1)"
                                className="p-1 hover:bg-slate-200 border border-slate-250 rounded text-emerald-600 transition-all active:scale-95 bg-white"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleModifyBread(team.id, -1)}
                                title="수동 빵 삭감 (-1)"
                                className="p-1 hover:bg-slate-200 border border-slate-250 rounded text-red-650 transition-all active:scale-95 bg-white"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-4 bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-500 leading-relaxed font-mono">
                    ※ <strong>마스터 수동 기입 키</strong>: 특정 모둠의 규정 제재 발생 또는 티켓 전산 정밀 조율이 필요할 경우 수동으로 실시간 개입 보정이 가능합니다.
                  </div>
                </div>

                {/* Detailed voting allocation listing (Column 6) */}
                <div className="lg:col-span-6 flex flex-col justify-between">
                  <div>
                    <h4 className="text-sm font-black text-slate-800 mb-3 flex items-center gap-1.5 uppercase font-mono">
                      🔍 {room.currentRound}R 실시간 개별 베팅 세부 정산서 (Detail Allocation)
                    </h4>
                    <p className="text-xxs text-slate-400 mb-4">어느 모둠이 어느 땅에 몇 장의 티켓을 배분했는지의 핵심 정보입니다.</p>

                    <div className="bg-slate-50 border border-slate-250 rounded-2xl p-4.5 max-h-[300px] overflow-y-auto">
                      {temporaryResult ? (
                        <div className="space-y-3">
                          
                          {/* Rates disclosure privately inside Teacher Page */}
                          <div className="grid grid-cols-2 gap-3 pb-3 border-b border-slate-200/50 mb-3 text-xxs font-mono">
                            <div className="bg-white border p-2.5 rounded-lg border-slate-200 shadow-xxs">
                              <span className="text-slate-440 block mb-0.5">🌾 풍요의 땅 비율</span>
                              <span className="font-extrabold text-xs text-slate-800 block">
                                빵 {temporaryResult.abundanceBread}개 / 티켓 {temporaryResult.abundanceTickets}장
                              </span>
                              <span className="text-emerald-650 font-black mt-1 block">
                                → 티켓당 빵 {temporaryResult.abundanceStatus === 'bankrupt' ? '0' : temporaryResult.abundanceRate}개
                              </span>
                            </div>
                            <div className="bg-white border p-2.5 rounded-lg border-slate-200 shadow-xxs">
                              <span className="text-slate-440 block mb-0.5">🪵 기근의 땅 비율</span>
                              <span className="font-extrabold text-xs text-slate-800 block">
                                빵 {temporaryResult.famineBread}개 / 티켓 {temporaryResult.famineTickets}장
                              </span>
                              <span className="text-emerald-650 font-black mt-1 block">
                                → 티켓당 빵 {temporaryResult.famineStatus === 'bankrupt' ? '0' : temporaryResult.famineRate}개
                              </span>
                            </div>
                          </div>

                          {/* List of team decisions details */}
                          <div className="space-y-2">
                            {teams.map(t => {
                              const gain = temporaryResult.teamGains[t.id];
                              return (
                                <div key={t.id} className="flex justify-between items-center py-2 border-b border-slate-200 last:border-0">
                                  <span className="text-xs font-black text-slate-700">{t.name}</span>
                                  <div className="flex items-center gap-3.5 text-[11px] font-mono">
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                      gain?.land === 'abundance' 
                                        ? 'bg-blue-50 text-blue-700 border border-blue-200' 
                                        : gain?.land === 'famine'
                                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                        : 'bg-slate-200 text-slate-500'
                                    }`}>
                                      {gain?.land === 'abundance' ? '풍요' : gain?.land === 'famine' ? '기근' : '미선택'}
                                    </span>
                                    <span className="text-slate-500 text-xxs">
                                      베팅: <strong className="text-blue-600">{gain?.ticketsBet || 0}장</strong>
                                    </span>
                                    <span className="text-slate-500 text-xxs">
                                      획득: <strong className="text-emerald-600">+{gain?.breadGained || 0}개</strong>
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                        </div>
                      ) : (
                        <p className="text-slate-450 text-xs text-center py-8">아직 정산 결과가 발표되지 않았습니다. 라운드가 정산 마감되면 세부 정산 데이터 블록이 이 자리에 나타납니다.</p>
                      )}
                    </div>
                  </div>

                  {/* Secret Security Code details inside Teacher Page popup */}
                  <div className="mt-4 bg-emerald-50 border border-emerald-250 p-4 rounded-2xl flex justify-between items-center">
                    <div className="flex items-center gap-2.5">
                      <div className="bg-emerald-100 border p-2 rounded-lg border-emerald-300">
                        <Key className="w-4 h-4 text-emerald-800" />
                      </div>
                      <div>
                        <span className="text-[10px] text-emerald-800 font-bold block uppercase leading-none mb-1 font-mono">Security Teacher Code</span>
                        <span className="text-sm font-extrabold text-slate-800">모둠 티켓 수동 추가 보안인증 단추</span>
                      </div>
                    </div>

                    <div className="bg-white px-4 py-2 border border-emerald-200 rounded-xl font-mono text-xl font-black text-emerald-700 tracking-wider">
                      {room.teacherCode}
                    </div>
                  </div>

                </div>

              </div>

              {/* Close footer button */}
              <div className="mt-8 pt-4 border-t border-slate-150 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={handleDownloadLog}
                  className="px-5 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold text-xs rounded-xl border border-slate-200 transition-all font-mono shadow-sm"
                >
                  📥 엑셀용 게임 로그 추출
                </button>
                <button
                  type="button"
                  onClick={() => setShowTeacherModal(false)}
                  className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs rounded-xl transition-all shadow-md"
                >
                  제어판 닫기
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ----------------- SECURITY FLOW STEP 1 MODAL ----------------- */}
      <AnimatePresence>
        {showSecurityStep1 && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-200 max-w-md w-full rounded-2xl p-6 shadow-xl relative"
            >
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2 mb-3">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                보안 강령 1단계 경고
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                "교사 인증 코드가 학생들에게 노출되지 않도록 각별히 주의해주세요. 이 인증 코드는 학생이 티켓을 개별 추가 구매할 때 필요한 비밀번호입니다."
              </p>
              
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowSecurityStep1(false)}
                  className="px-4 py-2 bg-slate-50 border border-slate-200 text-slate-500 font-bold rounded-lg text-xs"
                >
                  취소
                </button>
                <button
                  onClick={() => {
                    setShowSecurityStep1(false);
                    setShowSecurityStep2(true);
                  }}
                  className="px-5 py-2.5 bg-amber-500 hover:bg-amber-605 text-white font-extrabold rounded-lg text-xs transition-all shadow-sm"
                >
                  확인 및 동의
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ----------------- SECURITY FLOW STEP 2 MODAL ----------------- */}
      <AnimatePresence>
        {showSecurityStep2 && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-200 max-w-sm w-full rounded-2xl p-6 shadow-xl text-center"
            >
              <span className="text-[10px] font-mono tracking-widest text-slate-400 font-bold uppercase">TEACHER CONFIDENTIAL KEY</span>
              
              {/* Massive Safety Password Reveal */}
              <div className="my-6 bg-amber-50 border border-amber-250 py-4 rounded-xl">
                <span className="text-5xl font-mono font-black text-amber-750 tracking-widest block">
                  {room.teacherCode}
                </span>
              </div>

              <p className="text-xs text-slate-500 mb-6 leading-relaxed">
                학생이 보너스 투표권을 발급 요청할 때 단말기에 이 번호를 입력해주세요. 학생들이 직접 보지 않도록 선생님 단말기에서 확인 후 입력하는 것이 좋습니다.
              </p>

              <button
                onClick={() => setShowSecurityStep2(false)}
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-xl transition-all text-sm shadow-md"
              >
                비밀번호 조회 닫기
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
