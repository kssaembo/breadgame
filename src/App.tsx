import React, { useState, useEffect } from 'react';
import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { db } from './firebase';
import { TeacherSetup } from './components/TeacherSetup';
import { TeacherDashboard } from './components/TeacherDashboard';
import { StudentView } from './components/StudentView';
import { Trophy, Shield, Users, LogIn, ArrowRight, RefreshCw, Sparkles, KeyRound } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Validate Connection on startup as mandated by the firebase-integration skill
async function testConnection() {
  try {
    const testDoc = doc(db, 'test', 'connection');
    await getDocFromServer(testDoc);
  } catch (err) {
    if (err instanceof Error && err.message.includes('offline')) {
      console.warn("Client seems offline. Please confirm Firebase setup status.");
    }
  }
}
testConnection();

export default function App() {
  // Extract query parameters manually for single-HTML ultra-compatibility
  const [queryParams, setQueryParams] = useState(() => {
    const search = window.location.search;
    const params = new URLSearchParams(search);
    return {
      role: params.get('role') || '',
      room: params.get('room') || '',
    };
  });

  const [inputRoomCode, setInputRoomCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  // Update page URL queries dynamically without losing page state
  const updateUrlParams = (role: string, room: string) => {
    const newUrl = `${window.location.origin}${window.location.pathname}?role=${role}&room=${room}`;
    window.history.pushState({ path: newUrl }, '', newUrl);
    setQueryParams({ role, room });
  };

  const handleCreateRoomSuccess = (roomCode: string) => {
    updateUrlParams('teacher', roomCode);
  };

  const handleExitGame = () => {
    // Empty query parameters to return to choice lobby
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.pushState({ path: cleanUrl }, '', cleanUrl);
    setQueryParams({ role: '', room: '' });
    setInputRoomCode('');
    setJoinError('');
  };

  const handleStudentJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = inputRoomCode.trim();
    if (code.length !== 4) {
      setJoinError('올바른 4자리 방 번호를 입력해 주세요.');
      return;
    }

    setJoining(true);
    setJoinError('');

    try {
      // Direct Firestore check to verify room actually exists before letting student in
      const roomRef = doc(db, 'rooms', code);
      const roomSnap = await getDoc(roomRef);

      if (roomSnap.exists()) {
        updateUrlParams('student', code);
      } else {
        setJoinError('존재하지 않는 방 번호입니다. 코드를 다시 한 번 확인해주세요.');
      }
    } catch (err) {
      console.error(err);
      setJoinError('방 정보를 동기화하는 도중 에러가 발생했습니다.');
    } finally {
      setJoining(false);
    }
  };

  const { role, room } = queryParams;

  // ----------------------------------------------------
  // ROUTE 1: TEACHER INTERFACES
  // ----------------------------------------------------
  if (role === 'teacher') {
    if (room) {
      return (
        <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
          <TeacherDashboard roomCode={room} onExit={handleExitGame} />
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 font-sans py-8">
        <div className="max-w-4xl mx-auto px-4 mb-4">
          <button
            onClick={handleExitGame}
            className="px-4 py-2 border border-slate-200 bg-white text-slate-600 hover:text-slate-950 rounded-xl text-xs font-bold shadow-sm transition-all"
          >
            ← 메인화면으로 돌아가기
          </button>
        </div>
        <TeacherSetup onRoomCreated={handleCreateRoomSuccess} />
      </div>
    );
  }

  // ----------------------------------------------------
  // ROUTE 2: STUDENT INTERFACES
  // ----------------------------------------------------
  if (role === 'student' && room) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 font-sans py-6">
        <div className="max-w-md mx-auto px-4 mb-3 flex justify-between items-center">
          <span className="text-xs text-amber-600 font-mono font-black uppercase tracking-tight">Arena Client</span>
          <button
            onClick={handleExitGame}
            className="text-xs text-slate-500 hover:text-slate-900 border-b border-slate-300"
          >
            방 나가기
          </button>
        </div>
        <StudentView roomCode={room} onExit={handleExitGame} />
      </div>
    );
  }

  // ----------------------------------------------------
  // ROUTE 3: DEFAULT LOBBY / INTRO CARD
  // ----------------------------------------------------
  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden bg-gradient-to-tr from-amber-500/5 via-slate-50 to-amber-500/5 select-none" id="main-lobby-gate">
      
      {/* Visual Accent Orbs */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-amber-200/25 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-200 to-transparent" />

      <div className="w-full max-w-lg bg-white border-2 border-amber-400 rounded-3xl p-8 md:p-10 shadow-[0_20px_50px_rgba(230,195,150,0.15)] relative overflow-hidden">
        
        {/* Upper Accent */}
        <div className="absolute -top-12 -left-12 w-32 h-32 bg-amber-100/40 rounded-full blur-2xl" />

        <div className="text-center mb-8 relative">
          <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-250 px-3.5 py-1.5 rounded-full mb-4">
            <Trophy className="w-4 h-4 text-amber-600" />
            <span className="text-amber-800 text-xs font-extrabold tracking-wide">지니어스한 학급 활동</span>
          </div>

          <h1 className="text-4xl font-extrabold text-slate-900 font-display uppercase tracking-tight">
            풍요와 기근
          </h1>
          <p className="text-xxs font-mono text-amber-605 tracking-widest uppercase mt-1 bg-amber-50 px-2 py-0.5 rounded-md inline-block">
            Abundance and Famine
          </p>
          <p className="text-sm text-slate-600 max-w-xs mx-auto mt-4 leading-relaxed font-medium">
            한정된 빵을 차지하기 위한 무한 두뇌 게임! 더 많은 빵을 차지하세요.
          </p>
        </div>

        {/* Action Dual Sections */}
        <div className="space-y-6">

          {/* Student Access Box Form */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 shadow-sm">
            <span className="text-xs font-extrabold text-slate-600 block mb-3 tracking-wide">
              방 번호 입력 (room number)
            </span>
            
            <form onSubmit={handleStudentJoin} className="flex gap-2.5">
              <input
                type="text"
                maxLength={4}
                pattern="[0-9]*"
                inputMode="numeric"
                value={inputRoomCode}
                onChange={(e) => {
                  setInputRoomCode(e.target.value.replace(/[^0-9]/g, ''));
                  setJoinError('');
                }}
                disabled={joining}
                placeholder="****"
                className="flex-1 min-w-0 bg-white border border-slate-250 focus:border-amber-500 rounded-xl px-4 py-3 font-mono font-bold text-lg tracking-widest text-center text-amber-700 outline-none focus:ring-1 focus:ring-amber-500/20"
              />
              <button
                type="submit"
                id="btn-join-room"
                disabled={joining || inputRoomCode.length !== 4}
                className="w-32 shrink-0 bg-amber-500 hover:bg-amber-600 disabled:opacity-35 text-white shadow-md disabled:shadow-none rounded-xl font-extrabold transition-all flex items-center justify-center gap-1.5 hover:scale-[1.02] active:scale-95 text-sm whitespace-nowrap"
              >
                {joining ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                입장
              </button>
            </form>

            {joinError && (
              <p className="text-red-650 text-xxs mt-2.5 font-sans font-medium text-center bg-red-50 py-1.5 px-3 rounded-lg border border-red-200">
                {joinError}
              </p>
            )}
          </div>

          <div className="relative flex items-center justify-center py-2">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <span className="relative bg-white px-4 text-[10px] font-mono text-slate-450 block uppercase">
              OR ACTION ROOM
            </span>
          </div>

          {/* Teacher Creation Box */}
          <button
            onClick={() => updateUrlParams('teacher', '')}
            id="btn-go-teacher-setup"
            className="w-full bg-slate-50 hover:bg-amber-50/50 hover:border-amber-300 text-left border border-slate-200 p-4.5 rounded-2xl flex items-center justify-between group transition-all active:scale-98 shadow-sm"
          >
            <div className="flex items-center gap-4">
              <div className="bg-amber-50 p-3 rounded-xl border border-amber-100 group-hover:border-amber-200">
                <KeyRound className="w-5 h-5 text-amber-600" />
              </div>
              <div className="text-left">
                <span className="font-extrabold text-sm text-slate-800 block group-hover:text-amber-800 transition-colors">
                  선생님으로 새로운 게임 개설
                </span>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  라운드 수, 제한시간, 팀 등록 등 대시보드 셋업
                </span>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-450 group-hover:text-amber-605 group-hover:translate-x-1 transition-all" />
          </button>

        </div>

        {/* Bottom Credits info */}
        <div className="text-center mt-8 text-[10px] text-slate-450 space-y-1.5">
          <div className="flex items-center justify-center gap-1 font-mono text-[9px] text-slate-400">
            <Shield className="w-3.5 h-3.5 text-slate-400" />
            <span>Realtime Firestore Tunnel Connected</span>
          </div>
          <p className="font-sans text-[10px] text-slate-450">
            {"ⓒ 2026. Kwon's class. All rights reserved."}
          </p>
        </div>

      </div>
    </div>
  );
}

