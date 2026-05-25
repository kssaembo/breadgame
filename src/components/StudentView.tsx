import React, { useState, useEffect } from 'react';
import { 
  collection, 
  doc, 
  updateDoc, 
  onSnapshot, 
  setDoc,
  increment,
  writeBatch
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Room, Team, Vote, RoundResult, GameStatus, LandType } from '../types';
import { 
  Shield, 
  Ticket, 
  CheckCircle, 
  Lock, 
  HelpCircle, 
  Sparkles, 
  Award, 
  AlertCircle, 
  Plus, 
  Minus,
  Check,
  Zap,
  Trophy
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface StudentViewProps {
  roomCode: string;
  onExit: () => void;
}

export function StudentView({ roomCode, onExit }: StudentViewProps) {
  const [room, setRoom] = useState<Room | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [results, setResults] = useState<RoundResult[]>([]);
  
  // Student identity persistent states
  const [teamId, setTeamId] = useState<string>(() => {
    return localStorage.getItem(`genius_team_id_${roomCode}`) || '';
  });

  // Betting Form
  const [ticketsBet, setTicketsBet] = useState<number>(1);
  const [isSubmittingVote, setIsSubmittingVote] = useState(false);

  // Bonus tickect buy
  const [showBonusModal, setShowBonusModal] = useState(false);
  const [inputTeacherCode, setInputTeacherCode] = useState('');
  const [bonusError, setBonusError] = useState('');
  const [bonusSuccess, setBonusSuccess] = useState(false);

  // Real-time Firestore sync
  useEffect(() => {
    const roomRef = doc(db, 'rooms', roomCode);
    const unsubRoom = onSnapshot(roomRef, (snapshot) => {
      if (snapshot.exists()) {
        setRoom(snapshot.data() as Room);
      }
    }, (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}`));

    const teamsRef = collection(db, 'rooms', roomCode, 'teams');
    const unsubTeams = onSnapshot(teamsRef, (snapshot) => {
      const list: Team[] = [];
      snapshot.forEach(d => {
        list.push(d.data() as Team);
      });
      setTeams(list);
    }, (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}/teams`));

    const votesRef = collection(db, 'rooms', roomCode, 'votes');
    const unsubVotes = onSnapshot(votesRef, (snapshot) => {
      const list: Vote[] = [];
      snapshot.forEach(d => {
        list.push(d.data() as Vote);
      });
      setVotes(list);
    }, (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}/votes`));

    const resultsRef = collection(db, 'rooms', roomCode, 'results');
    const unsubResults = onSnapshot(resultsRef, (snapshot) => {
      const list: RoundResult[] = [];
      snapshot.forEach(d => {
        list.push(d.data() as RoundResult);
      });
      setResults(list);
    }, (err) => handleFirestoreError(err, OperationType.GET, `rooms/${roomCode}/results`));

    return () => {
      unsubRoom();
      unsubTeams();
      unsubVotes();
      unsubResults();
    };
  }, [roomCode]);

  if (!room) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="relative w-16 h-16 mb-4">
          <div className="absolute inset-0 border-2 border-amber-500 rounded-full animate-ping opacity-25" />
          <div className="absolute inset-0 border-4 border-amber-500/20 border-t-amber-500 rounded-full animate-spin" />
        </div>
        <p className="text-slate-500 font-mono text-sm uppercase tracking-widest">Opening Arena Gates...</p>
        <p className="text-slate-400 text-xs mt-1">방 정보를 수신하고 있습니다. 잠시만 대기해주세요.</p>
      </div>
    );
  }

  // Get active student team document
  const myTeam = teams.find(t => t.id === teamId);

  const handleSelectMyTeam = (selectedId: string) => {
    setTeamId(selectedId);
    localStorage.setItem(`genius_team_id_${roomCode}`, selectedId);
  };

  // Check if I have already voted in current round
  const myActiveVote = votes.find(v => v.round === room.currentRound && v.teamId === teamId);

  // [액션 1] 땅 선택 및 비밀 투표 제출
  const handleSubmitVote = async (selectedLand: LandType) => {
    if (!myTeam) return;
    if (ticketsBet < 1 || ticketsBet > myTeam.tickets) {
      alert(`보유하신 투표권(${myTeam.tickets}장) 내에서 선택해 주십시오.`);
      return;
    }

    setIsSubmittingVote(true);
    const voteDocId = `round${room.currentRound}_${teamId}`;
    
    try {
      const voteRef = doc(db, 'rooms', roomCode, 'votes', voteDocId);
      await setDoc(voteRef, {
        id: voteDocId,
        round: room.currentRound,
        teamId: teamId,
        teamName: myTeam.name,
        ticketsBet: ticketsBet,
        land: selectedLand,
        submittedAt: Date.now()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}/votes/${voteDocId}`);
    } finally {
      setIsSubmittingVote(false);
    }
  };

  // [액션 2] 티켓 추가 충전 (교사 보증 토큰 입력)
  const handleChargeTicket = async () => {
    setBonusError('');
    if (inputTeacherCode.trim() !== room.teacherCode) {
      setBonusError('인증 코드가 일치하지 않습니다.');
      return;
    }

    try {
      const teamRef = doc(db, 'rooms', roomCode, 'teams', teamId);
      await updateDoc(teamRef, {
        tickets: increment(1),
        createdTickets: increment(1)
      });

      setBonusSuccess(true);
      setTimeout(() => {
        setBonusSuccess(false);
        setShowBonusModal(false);
        setInputTeacherCode('');
      }, 1500);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}/teams/${teamId}`);
    }
  };

  // ----------------------------------------------------
  // RENDER STEP 0: TEAM SELECTION SCANNABLE LOBBY
  // ----------------------------------------------------
  if (!teamId || !myTeam) {
    return (
      <div className="w-full max-w-md mx-auto px-4 py-8" id="student-team-selection">
        <div className="bg-white border border-amber-200 rounded-2xl p-6 md:p-8 shadow-[0_10px_35px_rgba(230,195,150,0.1)] relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl" />
          
          <div className="text-center mb-6">
            <Shield className="w-10 h-10 text-amber-600 mx-auto mb-3" />
            <span className="text-[10px] font-mono tracking-widest text-amber-600 font-bold uppercase">SECURE ENTRANCE</span>
            <h2 className="text-xl font-bold text-slate-850 mt-1">소속 팀 선택</h2>
            <p className="text-xs text-slate-500 mt-1">
              학습자 단말기입니다. 선생님이 등록해주신 자신의 팀을 목록에서 골라주세요.
            </p>
          </div>

          <div className="space-y-2 mt-4 max-h-[300px] overflow-y-auto pr-1">
            {teams.length === 0 ? (
              <p className="text-center text-slate-450 text-xs py-6">선생님이 방에서 팀을 준비하고 있는 중입니다...</p>
            ) : (
              teams.map(t => (
                <button
                  key={t.id}
                  id={`btn-select-team-${t.id}`}
                  onClick={() => handleSelectMyTeam(t.id)}
                  className="w-full bg-slate-50 hover:bg-amber-50/50 hover:border-amber-300 text-left border border-slate-200 py-3.5 px-4 rounded-xl text-slate-700 transition-all font-bold flex justify-between items-center group active:scale-98"
                >
                  <span>{t.name}</span>
                  <span className="text-[10px] text-slate-400 group-hover:text-amber-700 font-mono uppercase tracking-widest flex items-center gap-1">
                    선택하기
                    <span className="text-xs group-hover:translate-x-0.5 transition-transform">→</span>
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-150 flex justify-between items-center text-[10px] font-mono text-slate-450">
            <span>방 번호: {roomCode}</span>
            <button 
              onClick={onExit}
              className="hover:text-amber-700 hover:underline"
            >
              나가기
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active round detailed results for my team
  const currentRoundResult = results.find(r => r.round === room.currentRound);
  const myGain = currentRoundResult?.teamGains[teamId];

  // ----------------------------------------------------
  // MAIN RENDERING SUB-VIEWS
  // ----------------------------------------------------
  return (
    <div className="w-full max-w-md mx-auto px-4 py-4" id="student-main-arena">
      
      {/* Dynamic Status Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between mb-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="bg-amber-100 border border-amber-200 w-8 h-8 rounded-lg flex items-center justify-center text-amber-800 font-mono text-xs font-black">
            {room.currentRound > 0 ? `${room.currentRound}R` : 'LOB'}
          </div>
          <div>
            <span className="text-[9px] text-slate-400 font-mono block uppercase">PARTICIPANT TEAM</span>
            <span className="text-sm font-extrabold text-slate-800 tracking-tight">{myTeam.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Ticket info pill */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1 text-right">
            <span className="text-[9px] text-slate-400 block leading-none font-mono">TICKET BALANCE</span>
            <span className="text-sm font-bold text-blue-600 font-mono leading-none inline-flex items-center gap-1 mt-1">
              <Ticket className="w-3.5 h-3.5" />
              {myTeam.tickets}장
            </span>
          </div>
        </div>
      </div>

      {/* LOBBY / SETUP STATUS: WAITING FOR START */}
      {room.status === GameStatus.SETUP && (
        <div className="bg-white border border-amber-200 rounded-2xl p-8 text-center shadow-md flex flex-col items-center">
          <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center mb-4 border border-amber-100 animate-pulse">
            <Shield className="w-6 h-6 text-amber-600" />
          </div>
          <h3 className="text-lg font-bold text-slate-805 mb-2">지니어스 대기실 입장</h3>
          <p className="text-xs text-slate-500 leading-relaxed mb-6">
            현재 셋업 단계를 통과하였습니다. 선생님이 대형 빔프로젝터에서 1라운드를 시작할 때까지 침착하게 배정을 생각하며 전략을 의논해보세요.
          </p>
          <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-150 px-4 py-2 rounded-xl text-[10px] font-mono text-slate-500">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            선생님의 개시 신호를 수신하는 중...
          </div>
        </div>
      )}

      {/* PLAYING STATUS: THE CHERISHED SECRET BALLOT WINDOW */}
      {room.status === GameStatus.PLAYING && (
        <div>
          {myActiveVote ? (
            /* CASE A: USER ALREADY VOTED (LOCKDOWN STATE) */
            <div className="bg-white border border-emerald-200 rounded-2xl p-8 text-center shadow-md flex flex-col items-center relative overflow-hidden animate-fade-in">
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-xl pointer-events-none" />
              <div className="w-12 h-12 bg-emerald-50 border border-emerald-100 rounded-full flex items-center justify-center mb-4 text-emerald-605">
                <CheckCircle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-805 mb-2">지니어스 비밀 베팅 완료</h3>
              
              <div className="my-4 bg-slate-50 border border-emerald-100 px-4 py-3 rounded-xl font-mono text-xs w-full max-w-xs">
                <div className="flex justify-between py-1 border-b border-slate-200/50">
                  <span className="text-slate-550">베팅한 대상지</span>
                  <span className="text-emerald-650 font-black">{myActiveVote.land === 'abundance' ? '풍요의 땅 🌾' : '기근의 땅 🪵'}</span>
                </div>
                <div className="flex justify-between py-1 mt-1">
                  <span className="text-slate-550">지출한 티켓 수</span>
                  <span className="text-amber-700 font-extrabold">{myActiveVote.ticketsBet}장</span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed max-w-xs mt-2">
                투표가 성공적으로 Firestore 블록에 안착되었습니다. 다른 모둠들의 베팅이 전원 끝난 후 선생님이 자원 결과를 공개할 때까지 대기하세요!
              </p>
            </div>
          ) : (
            /* CASE B: ACTIVE BETTING ENTRY FORM */
            <div className="bg-white border border-amber-200 rounded-2xl p-6 shadow-md relative">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-600 block mb-3">SECRET VOTE FORM</span>
              <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-600" />
                {room.currentRound}라운드 비밀 땅 선택
              </h3>

              {/* Slider / Adjusted values control key */}
              <div className="bg-slate-50 border border-slate-250 rounded-2xl p-4 mb-6">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs font-bold text-slate-600">사용할 티켓 수</span>
                  <span className="text-xs text-blue-600 font-semibold font-mono">보유: {myTeam.tickets}장</span>
                </div>
                
                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    disabled={ticketsBet <= 1}
                    onClick={() => setTicketsBet(prev => prev - 1)}
                    className="p-2 border border-slate-200 bg-white rounded-xl hover:bg-slate-100 disabled:opacity-25 text-slate-800 transition-all active:scale-95 shadow-sm"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <div className="text-center">
                    <span className="text-4xl font-mono font-black text-amber-605">{ticketsBet}</span>
                    <span className="text-xs text-slate-500 font-mono ml-1">TICKETS</span>
                  </div>
                  <button
                    type="button"
                    disabled={ticketsBet >= myTeam.tickets}
                    id="btn-increment-ticket"
                    onClick={() => setTicketsBet(prev => Math.min(myTeam.tickets, prev + 1))}
                    className="p-2 border border-slate-200 bg-white rounded-xl hover:bg-slate-100 disabled:opacity-25 text-slate-800 transition-all active:scale-95 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-4">
                  <input
                    type="range"
                    min="1"
                    max={Math.max(1, myTeam.tickets)}
                    value={ticketsBet}
                    onChange={(e) => setTicketsBet(Math.min(myTeam.tickets, parseInt(e.target.value) || 1))}
                    className="w-full accent-amber-500 h-1 bg-slate-200 rounded-lg cursor-pointer"
                  />
                </div>
              </div>

              {/* Ground Choice Interactive Buttons */}
              <div className="flex flex-col gap-3">
                <button
                  onClick={() => handleSubmitVote(LandType.ABUNDANCE)}
                  disabled={isSubmittingVote || myTeam.tickets === 0}
                  id="btn-vote-abundance"
                  className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-650 hover:from-blue-700 hover:to-indigo-750 disabled:opacity-40 text-white font-extrabold rounded-xl transition-all shadow-md active:scale-98 flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-amber-250 animate-pulse" />
                  풍요의 땅으로 이동 (Abundance 🌾)
                </button>
                <button
                  onClick={() => handleSubmitVote(LandType.FAMINE)}
                  disabled={isSubmittingVote || myTeam.tickets === 0}
                  id="btn-vote-famine"
                  className="w-full py-4 bg-gradient-to-r from-amber-550 to-amber-650 hover:from-amber-650 hover:to-amber-700 disabled:opacity-40 text-white font-extrabold rounded-xl transition-all shadow-md active:scale-98 flex items-center justify-center gap-2"
                >
                  <Zap className="w-4 h-4 text-yellow-355 animate-pulse" />
                  기근의 땅으로 이동 (Famine 🪵)
                </button>
              </div>

              {myTeam.tickets === 0 && (
                <p className="text-center text-red-650 text-xs mt-3 bg-red-50 border border-red-200 p-2.5 rounded-lg flex items-center gap-1.5 justify-center">
                  <AlertCircle className="w-4 h-4" /> 보유 티켓을 모두 다 소진하여 더 이상 투표할 수 없습니다!
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ROUND ENDED IN MASTER: SILENT PENDING */}
      {room.status === GameStatus.ROUND_ENDED && (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-md flex flex-col items-center">
          <div className="relative w-12 h-12 mb-4">
            <div className="absolute inset-0 border border-amber-500 rounded-full animate-ping opacity-25" />
            <div className="absolute inset-0 bg-amber-50 border border-amber-200 rounded-full flex items-center justify-center text-amber-600">
              <Lock className="w-5 h-5 animate-pulse" />
            </div>
          </div>
          <h3 className="text-base font-bold text-slate-850 mb-2">실시간 투표 봉인 완료</h3>
          <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
            해당 라운드 제한 시간이 다 되었거나 교사에 의해 마감되었습니다. 자물쇠가 걸려 변조가 철저히 방지됩니다. 선생님이 결과를 공개할 때까지 전면 스크린을 함께 주목해 주세요!
          </p>
        </div>
      )}

      {/* RESULT SHOWCASE STATE: DYNAMIC REVEAL HIGHLIGHT ON SUBMITTED BETTING */}
      {room.status === GameStatus.SHOWING_RESULT && (
        <div className="bg-white border-2 border-amber-300 rounded-2xl p-6 shadow-md relative overflow-hidden">
          <span className="text-[9px] font-mono tracking-widest text-emerald-600 font-extrabold block uppercase">CALCULATED OUTCOME</span>
          <h3 className="text-lg font-bold text-slate-850 mt-1 mb-5 flex items-center gap-1.5">
            <Award className="w-5 h-5 text-amber-600" />
            {room.currentRound}R 결과 자원 보고서
          </h3>

          <div className="space-y-4">
            {myGain ? (
              myGain.land === 'none' ? (
                <div className="text-center py-6 bg-slate-50 border border-slate-200 rounded-2xl">
                  <HelpCircle className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-500">이번 라운드 투표에 참여하지 않았습니다.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* outcome showcase box */}
                  <div className={`p-5 rounded-2xl border text-center ${
                    myGain.breadGained > 0 ? 'bg-gradient-to-b from-emerald-50/50 to-white border-emerald-305' : 'bg-gradient-to-b from-red-50/50 to-white border-red-305'
                  }`}>
                    <span className="text-[10px] text-slate-450 block mb-1 uppercase font-mono">YOUR DEPLOYMENT STATUS</span>
                    <span className="text-sm font-bold text-slate-700 block mb-2">
                      {myGain.land === 'abundance' ? '풍요의 땅 🌾' : '기근의 땅 🪵'} 선택
                    </span>

                    <div className="my-3">
                      <span className="text-xs text-slate-500 block">획득한 빵 (Bread)</span>
                      <span className={`text-5xl font-mono font-black tracking-tight ${myGain.breadGained > 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                        +{myGain.breadGained} <span className="text-xl">개</span>
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                      {myGain.breadGained > 0 
                        ? '훌륭합니다! 다른 마찰 그룹과의 경쟁에서 자원을 선방하여 이득을 취했습니다. 🎉' 
                        : '아쉽게도 해당 땅에 베팅된 총 티켓 수가 빵 배정량을 초과하여 과수요가 누적, 파산하였습니다.'}
                    </p>
                  </div>
                </div>
              )
            ) : (
              <p className="text-xs text-slate-500 text-center py-4">결과 정산 중입니다. 잠시만 기다리십시오.</p>
            )}

            {/* Current aggregate status board */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex justify-between items-center">
              <div>
                <span className="text-[9px] text-slate-450 block font-mono">My Accumulated Score</span>
                <span className="text-sm font-bold text-slate-800 font-mono">{myTeam.score}개</span>
              </div>
              <div className="text-right">
                <span className="text-[9px] text-slate-450 block font-mono">My Remaining Tickets</span>
                <span className="text-sm font-bold text-blue-650 font-mono">{myTeam.tickets}장</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ENDED STATE GAME ENDING OVERVIEW */}
      {room.status === GameStatus.ENDED && (
        <div className="bg-white border border-amber-200 rounded-2xl p-8 text-center shadow-md flex flex-col items-center">
          <Trophy className="w-12 h-12 text-amber-500 mb-4 animate-bounce" />
          <h3 className="text-lg font-bold text-slate-850 mb-2">지니어스 게임 종료</h3>
          <p className="text-xs text-slate-500 max-w-xs leading-relaxed mb-6">
            모든 라운드가 공식 종료되었습니다! 웅장한 메인 순위판 화면을 보고 본인의 세션 등수를 최종 확인하세요.
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-xl py-3 px-6 text-center font-mono text-xs w-full max-w-xs">
            <span className="text-slate-500 block font-bold">최종 합계 획득 빵</span>
            <span className="text-3xl font-black text-amber-700 mt-1 block">{myTeam.score}개</span>
          </div>
        </div>
      )}

      {/* BOTTOM FLOATING AUXILIARY INTERFACE: BONUS VOUCHER & RESET */}
      {room.status !== GameStatus.ENDED && (
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setShowBonusModal(true)}
            id="btn-bonus-charge"
            className="flex-1 py-3 px-4 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 border border-slate-200 hover:text-emerald-700 text-slate-600 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 group font-mono shadow-sm"
          >
            <Zap className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
            보너스 티켓 충전 (+1)
          </button>
          
          <button
            type="button"
            onClick={() => {
              if (confirm("정격 팀 선택 화면으로 회귀하시겠습니까? (로컬 세션 파괴)")) {
                setTeamId('');
                localStorage.removeItem(`genius_team_id_${roomCode}`);
              }
            }}
            className="py-3 px-4 border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold transition-all shadow-sm"
          >
            팀 변경
          </button>
        </div>
      )}

      {/* ----------------- BONUS TICKET INPUT DIALOG ----------------- */}
      <AnimatePresence>
        {showBonusModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-200 rounded-2xl p-6 w-full max-w-sm shadow-xl relative"
            >
              <h4 className="text-base font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-emerald-600" />
                보너스 티켓 추가 승인
              </h4>
              <p className="text-xs text-slate-500 mb-5 leading-relaxed">
                선생님이 직접 로비의 승인용 4자리 보안 코드를 입력해 주시면 보너스 투표권 1개가 활성화됩니다.
              </p>

              <div className="space-y-4">
                <input
                  type="password"
                  pattern="[0-9]*"
                  inputMode="numeric"
                  maxLength={4}
                  value={inputTeacherCode}
                  onChange={(e) => {
                    setInputTeacherCode(e.target.value);
                    setBonusError('');
                  }}
                  placeholder="보안 인증코드 입력"
                  className="w-full bg-slate-50 border border-slate-200 focus:border-emerald-500 rounded-xl py-3 px-4 text-center text-2xl font-mono text-emerald-600 tracking-widest outline-none"
                />

                {bonusError && (
                  <p className="text-red-600 text-xxs text-center font-bold font-mono">{bonusError}</p>
                )}

                {bonusSuccess && (
                  <div className="flex items-center justify-center gap-1.5 text-emerald-600 text-xs font-bold font-mono animate-bounce py-1">
                    <Check className="w-5 h-5 text-emerald-600" /> 티켓 충전 성공! (+1)
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowBonusModal(false);
                      setInputTeacherCode('');
                      setBonusError('');
                    }}
                    className="flex-1 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-500"
                  >
                    닫기
                  </button>
                  <button
                    type="button"
                    onClick={handleChargeTicket}
                    className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 font-extrabold text-white rounded-lg text-xs"
                  >
                    티켓 발급 승인
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
