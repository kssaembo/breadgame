import React, { useState } from 'react';
import { doc, setDoc, writeBatch, collection } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { GameStatus } from '../types';
import { Trophy, Settings, Users, ArrowRight, Sparkles, QrCode, Copy, Check } from 'lucide-react';

interface TeacherSetupProps {
  onRoomCreated: (roomCode: string) => void;
}

export function TeacherSetup({ onRoomCreated }: TeacherSetupProps) {
  const [totalRounds, setTotalRounds] = useState<number>(10);
  const [minutes, setMinutes] = useState<number>(3);
  const [seconds, setSeconds] = useState<number>(0);
  const [teamNamesInput, setTeamNamesInput] = useState<string>('팀 가넷\n팀 지니어스\n팀 가이아\n팀 메르쿠리우스\n팀 엘리시움');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showLargeQr, setShowLargeQr] = useState(false);

  // Auto-generate some states
  const [previewRoomCode] = useState(() => Math.floor(1000 + Math.random() * 9000).toString());
  const [previewTeacherCode] = useState(() => Math.floor(1000 + Math.random() * 9000).toString());

  const handleCreateRoom = async () => {
    // Process team names
    const lines = teamNamesInput
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0);

    if (lines.length < 2) {
      alert('최소 2팀 이상 입력해주세요.');
      return;
    }

    setIsSubmitting(true);

    const roomDuration = minutes * 60 + seconds;
    const roomCode = previewRoomCode;

    try {
      const roomRef = doc(db, 'rooms', roomCode);
      
      // Batch write for atomically saving the room and teams
      const batch = writeBatch(db);

      // Create main room document
      batch.set(roomRef, {
        id: roomCode,
        roomCode: roomCode,
        totalRounds: totalRounds,
        roundDuration: roomDuration,
        currentRound: 0, // 0 means setup / waiting lobby
        status: GameStatus.SETUP,
        roundEndsAt: 0,
        teacherCode: previewTeacherCode,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      // Create each team with tickets equal to totalRounds
      lines.forEach((name, idx) => {
        const teamId = `team_${idx + 1}_${Math.random().toString(36).substring(2, 7)}`;
        const teamRef = doc(collection(db, 'rooms', roomCode, 'teams'), teamId);
        batch.set(teamRef, {
          id: teamId,
          name: name,
          score: 0, // starts with 0 bread
          tickets: totalRounds, // automatic allocation of ticket per round
          createdTickets: totalRounds,
        });
      });

      await batch.commit();
      onRoomCreated(roomCode);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomCode}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const studentJoinURL = `${window.location.origin}?room=${previewRoomCode}`;
  const qrCodeURL = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(studentJoinURL)}&color=b45309&bgcolor=ffffff`;

  const copyUrlToClipboard = () => {
    navigator.clipboard.writeText(studentJoinURL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8" id="teacher-setup-container">
      {/* Visual Identity Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-3 bg-amber-50 border border-amber-200/80 px-4 py-2 rounded-full mb-4">
          <Trophy className="w-5 h-5 text-amber-600 animate-bounce" />
          <span className="text-amber-800 font-mono text-sm uppercase tracking-widest font-black">The Genius Arena</span>
        </div>
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900 mb-2 font-display">
          풍요와 기근 <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-600 via-amber-500 to-amber-700 font-serif font-semibold italic">Game Master</span>
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Settings Column */}
        <div className="lg:col-span-12 xl:col-span-7 bg-white border border-amber-200 rounded-2xl p-6 md:p-8 shadow-[0_10px_35px_rgba(230,195,150,0.1)] relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
          
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-6 border-b border-amber-100 pb-3">
            <Settings className="w-5 h-5 text-amber-600" />
            게임 사전 설정 (Settings)
          </h2>

          <div className="space-y-6">
            {/* Rounds Setting */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                총 라운드 수 설정 <span className="text-amber-600 font-mono">({totalRounds} Rounds)</span>
              </label>
              <div className="flex gap-3 items-center">
                <input
                  type="number"
                  min="1"
                  max="15"
                  value={totalRounds}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value) || 0;
                    if (parsed > 15) {
                      setTotalRounds(15);
                    } else if (parsed < 1) {
                      setTotalRounds(1);
                    } else {
                      setTotalRounds(parsed);
                    }
                  }}
                  className="w-32 bg-slate-50 border border-slate-200 focus:border-amber-400 rounded-lg p-3 text-center text-xl text-slate-900 font-mono outline-none focus:ring-1 focus:ring-amber-500/20"
                />
                <span className="text-xs text-slate-450 font-medium font-sans">
                  (1~15 사이 숫자를 입력하세요. 최대 15라운드로 제한됩니다)
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-2">
                ※ 초기 배정 티켓 수는 설정된 전체 라운드 수와 매칭됩니다.
              </p>
            </div>

            {/* Timer Setting */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                라운드 제한 시간 <span className="text-amber-600 font-mono">({minutes}분 {seconds}초)</span>
              </label>
              <div className="flex gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={minutes}
                      onChange={(e) => setMinutes(Math.max(0, parseInt(e.target.value) || 0))}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-400 rounded-lg p-3 text-center text-xl text-slate-900 font-mono outline-none"
                    />
                    <span className="absolute right-3 top-3.5 text-xs text-slate-500">분</span>
                  </div>
                </div>
                <div className="flex-1">
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={seconds}
                      onChange={(e) => setSeconds(Math.max(0, Math.min(59, parseInt(e.target.value) || 0)))}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-amber-400 rounded-lg p-3 text-center text-xl text-slate-900 font-mono outline-none"
                    />
                    <span className="absolute right-3 top-3.5 text-xs text-slate-500">초</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Team Names Textarea */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-semibold text-slate-700">
                  참여할 팀 목록 입력 <span className="text-amber-600 font-mono">({teamNamesInput.split('\n').filter(l => l.trim()).length}개 팀)</span>
                </label>
                <span className="text-xs text-slate-400 font-medium">※ 한 줄당 한 팀의 이름을 적어주세요.</span>
              </div>
              <textarea
                rows={6}
                value={teamNamesInput}
                onChange={(e) => setTeamNamesInput(e.target.value)}
                placeholder="팀 가넷&#10;팀 지니어스&#10;팀 가이아"
                className="w-full bg-slate-50 border border-slate-200 focus:border-amber-400 rounded-xl p-4 text-slate-900 placeholder-slate-300 font-medium outline-none resize-none leading-relaxed transition-all"
              />
            </div>

            {/* Room Codes Preview */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-150 rounded-xl p-4 font-mono text-sm">
              <div>
                <span className="text-xs text-slate-500 block mb-1">예정 방 번호</span>
                <span className="text-xl text-amber-600 font-black tracking-widest">{previewRoomCode}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block mb-1">예정 인증코드 (학생 티켓용)</span>
                <span className="text-xl text-emerald-600 font-black tracking-widest">{previewTeacherCode}</span>
              </div>
            </div>

            <button
              onClick={handleCreateRoom}
              disabled={isSubmitting}
              id="btn-create-room"
              className="w-full bg-gradient-to-r from-amber-600 via-amber-500 to-semibold to-amber-700 text-white font-extrabold text-lg py-4 rounded-xl flex items-center justify-center gap-2 transition-all shadow-md hover:scale-[1.01]"
            >
              {isSubmitting ? '방 생성 중...' : '지니어스 방 셋업 완료 및 개설'}
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* QR Code and Quick Connect Column */}
        <div className="lg:col-span-12 xl:col-span-5 flex flex-col gap-6">
          <div className="bg-white border border-amber-250 rounded-2xl p-6 md:p-8 shadow-[0_10px_35px_rgba(230,195,150,0.1)] flex flex-col items-center text-center">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
              <QrCode className="w-5 h-5 text-amber-600" />
              실시간 참여 가이드
            </h2>
            
            <p className="text-sm text-slate-500 mb-6 leading-relaxed">
              선생님의 화면에 접속하기 위해 학생 기기(태블릿/스마트폰)로 아래 QR 코드를 읽거나 URL로 입장하게 하세요. (클릭 시 크게 보기 가능)
            </p>

            <div 
              onClick={() => setShowLargeQr(true)}
              className="w-full max-w-[210px] aspect-square bg-white rounded-2xl flex items-center justify-center border border-amber-200 shadow-sm overflow-hidden mb-6 p-2 ring-4 ring-amber-100/40 cursor-zoom-in hover:scale-105 active:scale-95 transition-all group relative"
              title="QR코드 크게 보기"
            >
              <img
                src={qrCodeURL}
                alt="Student Connection QR Code"
                className="w-full h-full object-contain rounded-xl"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold rounded-2xl">
                🔎 크게 보기
              </div>
            </div>

            <div className="w-full flex gap-2 mb-4 bg-slate-50 border border-slate-200 rounded-xl p-2.5 items-center">
              <input
                type="text"
                readOnly
                value={studentJoinURL}
                className="bg-transparent flex-1 outline-none text-xs text-slate-700 font-mono px-2 text-ellipsis overflow-hidden"
              />
              <button
                type="button"
                onClick={copyUrlToClipboard}
                title="Copy Quick URL"
                className="p-2 hover:bg-slate-200 rounded-lg text-amber-600 transition-all active:scale-95 animate-pulse"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="text-left w-full text-xs text-slate-500 space-y-1.5 bg-slate-50 p-3.5 rounded-lg border border-slate-150 font-mono">
              <div className="flex gap-2">
                <span className="text-amber-650">▶</span>
                <span>방 번호가 URL에 포함되어 자동 접속됩니다.</span>
              </div>
              <div className="flex gap-2">
                <span className="text-amber-650">▶</span>
                <span>데이터는 실시간 동기화로 백엔드 서버 없이 즉각 반영됩니다.</span>
              </div>
            </div>
          </div>

          <div className="bg-amber-50/50 border border-amber-200/60 rounded-2xl p-6 font-sans text-xs text-slate-600 flex flex-col gap-3">
            <span className="text-amber-850 font-black uppercase text-[11px] tracking-wider flex items-center gap-1 border-b border-amber-250/20 pb-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              게임 마스터 정보
            </span>
            <ul className="space-y-2 leading-relaxed text-slate-705">
              <li className="flex gap-1.5 items-start">
                <span className="text-amber-600 font-bold">1.</span>
                <span>게임 개설 후 보여지는 교사 페이지 화면은 학생들이 모두 볼 수 있게 화면에 띄워주세요.</span>
              </li>
              <li className="flex gap-1.5 items-start">
                <span className="text-amber-600 font-bold">2.</span>
                <span>학생들은 개별 태블릿으로 4자리 룸 번호를 적고(혹은 URL, QR접속) 접속합니다.</span>
              </li>
              <li className="flex gap-1.5 items-start">
                <span className="text-amber-600 font-bold">3.</span>
                <span>게임이 진행되면서 학생들은 자신의 태블릿에서 비밀투표를 진행합니다.</span>
              </li>
              <li className="flex gap-1.5 items-start">
                <span className="text-amber-600 font-bold">4.</span>
                <span>교사용 페이지에서는 학생들의 투표 내용이 실시간으로 집계되고 교사 관리자 페이지를 통해 게임 현황을 관리, 확인할 수 있습니다.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Large QR Modal Popup */}
      {showLargeQr && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50 transition-all cursor-zoom-out" onClick={() => setShowLargeQr(false)}>
          <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full shadow-2xl relative text-center flex flex-col items-center cursor-default" onClick={(e) => e.stopPropagation()}>
            <button 
              onClick={() => setShowLargeQr(false)}
              className="absolute top-4 right-4 p-2 bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 rounded-full transition-all text-xs font-bold"
            >
              ✕
            </button>
            <h3 className="text-lg font-bold text-slate-850 mb-1">대기실 접속용 QR 코드</h3>
            <p className="text-xs text-slate-500 mb-6">학생 기기의 카메라로 아래 QR 코드를 스캔하세요.</p>
            <div className="w-[280px] h-[280px] border border-amber-205 rounded-2xl p-2 bg-white shadow-md ring-8 ring-amber-50">
              <img
                src={qrCodeURL}
                alt="Large Student Connection QR Code"
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <p className="text-xs text-amber-800 font-black mt-6 tracking-widest bg-amber-50 px-4 py-1.5 rounded-lg border border-amber-200">
              방 번호: {previewRoomCode}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
