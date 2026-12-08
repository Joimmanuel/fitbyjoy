'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useUser } from '@/components/layout/UserProvider'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { MUSCLE_GROUP_COLORS } from '@/lib/constants'
import { MuscleGroup } from '@/types'
import { format, subDays, startOfWeek, endOfWeek } from 'date-fns'
import { Trophy, Zap, Target, TrendingUp, Flame, Lock, CheckCircle2, Star } from 'lucide-react'

interface Challenge {
  id: string
  title: string
  desc: string
  emoji: string
  type: 'pr' | 'streak' | 'volume' | 'consistency' | 'muscle'
  target: number
  current: number
  unit: string
  unlocked: boolean
  completed: boolean
  color: string
  reward: string
  muscle?: MuscleGroup
}

export default function ChallengePage() {
  const { userId } = useUser()
  const [challenges, setChallenges] = useState<Challenge[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    streak: 0,
    totalVolume: 0,
    weeklyWorkouts: 0,
    prMap: {} as Record<string, number>,
    muscleVolume: {} as Record<string, number>,
    totalSessions: 0,
  })

  useEffect(() => {
    if (!userId) return
    load()
  }, [userId])

  async function load() {
    const supabase = createClient()
    const today = new Date()
    const todayStr = format(today, 'yyyy-MM-dd')

    const [sessionsRes, logsRes] = await Promise.all([
      supabase.from('workout_sessions').select('id, date').eq('user_id', userId).order('date'),
      supabase.from('exercise_logs').select('exercise_name, muscle_group, weight, unit, sets, reps, created_at').eq('user_id', userId),
    ])

    const allSessions = sessionsRes.data || []
    const allLogs = logsRes.data || []

    // Streak
    const sessionDates = new Set(allSessions.map((s: any) => s.date))
    let streak = 0
    let checkDate = new Date()
    if (!sessionDates.has(todayStr)) checkDate = subDays(checkDate, 1)
    while (true) {
      const d = format(checkDate, 'yyyy-MM-dd')
      if (sessionDates.has(d)) { streak++; checkDate = subDays(checkDate, 1) } else break
    }

    // Total volume
    const totalVolume = Math.round(allLogs.reduce((a: number, l: any) => a + (l.weight * l.sets * l.reps), 0))

    // Weekly workouts (this week)
    const wStart = format(startOfWeek(today), 'yyyy-MM-dd')
    const wEnd = format(endOfWeek(today), 'yyyy-MM-dd')
    const weeklyWorkouts = allSessions.filter((s: any) => s.date >= wStart && s.date <= wEnd).length

    // PR map: best weight per exercise
    const prMap: Record<string, number> = {}
    allLogs.forEach((l: any) => {
      if (!prMap[l.exercise_name] || l.weight > prMap[l.exercise_name]) prMap[l.exercise_name] = l.weight
    })

    // Volume per muscle group
    const muscleVolume: Record<string, number> = {}
    allLogs.forEach((l: any) => {
      if (l.muscle_group) {
        muscleVolume[l.muscle_group] = (muscleVolume[l.muscle_group] || 0) + (l.weight * l.sets * l.reps)
      }
    })

    const s = { streak, totalVolume, weeklyWorkouts, prMap, muscleVolume, totalSessions: allSessions.length }
    setStats(s)
    setChallenges(buildChallenges(s, allLogs))
    setLoading(false)
  }

  function buildChallenges(s: typeof stats, allLogs: any[]): Challenge[] {
    // Get top PR per muscle for dynamic targets
    const bestByMuscle: Record<string, { name: string; weight: number; unit: string }> = {}
    allLogs.forEach((l: any) => {
      if (!l.muscle_group) return
      if (!bestByMuscle[l.muscle_group] || l.weight > bestByMuscle[l.muscle_group].weight)
        bestByMuscle[l.muscle_group] = { name: l.exercise_name, weight: l.weight, unit: l.unit }
    })

    const chestPR = bestByMuscle['Chest']
    const backPR = bestByMuscle['Back']
    const legPR = bestByMuscle['Leg']
    const shoulderPR = bestByMuscle['Shoulder']
    const bicepPR = bestByMuscle['Biceps']
    const tricepPR = bestByMuscle['Triceps']

    return [
      // === STREAK CHALLENGES ===
      {
        id: 'streak_3', title: '3-Day Warrior', desc: 'Train 3 days in a row',
        emoji: '🔥', type: 'streak', target: 3, current: Math.min(s.streak, 3),
        unit: 'days', unlocked: true, completed: s.streak >= 3,
        color: '#f97316', reward: 'Consistency Badge',
      },
      {
        id: 'streak_7', title: 'Week Crusher', desc: 'Train 7 days in a row',
        emoji: '⚡', type: 'streak', target: 7, current: Math.min(s.streak, 7),
        unit: 'days', unlocked: s.streak >= 3, completed: s.streak >= 7,
        color: '#eab308', reward: 'Iron Will Badge',
      },
      {
        id: 'streak_14', title: 'Unstoppable', desc: 'Train 14 days in a row',
        emoji: '🌟', type: 'streak', target: 14, current: Math.min(s.streak, 14),
        unit: 'days', unlocked: s.streak >= 7, completed: s.streak >= 14,
        color: '#8b5cf6', reward: 'Legend Badge',
      },

      // === VOLUME CHALLENGES ===
      {
        id: 'vol_10k', title: 'Volume Starter', desc: 'Lift a total of 10,000 kg',
        emoji: '💪', type: 'volume', target: 10000, current: Math.min(s.totalVolume, 10000),
        unit: 'kg', unlocked: true, completed: s.totalVolume >= 10000,
        color: '#00BFA5', reward: 'Iron Lifter Badge',
      },
      {
        id: 'vol_50k', title: 'Volume Beast', desc: 'Lift a total of 50,000 kg',
        emoji: '🏋️', type: 'volume', target: 50000, current: Math.min(s.totalVolume, 50000),
        unit: 'kg', unlocked: s.totalVolume >= 10000, completed: s.totalVolume >= 50000,
        color: '#3b82f6', reward: 'Beast Mode Badge',
      },
      {
        id: 'vol_100k', title: 'Volume God', desc: 'Lift a total of 100,000 kg',
        emoji: '🦾', type: 'volume', target: 100000, current: Math.min(s.totalVolume, 100000),
        unit: 'kg', unlocked: s.totalVolume >= 50000, completed: s.totalVolume >= 100000,
        color: '#ef4444', reward: 'God Tier Badge',
      },

      // === SESSION CHALLENGES ===
      {
        id: 'sessions_10', title: 'Getting Started', desc: 'Complete 10 workout sessions',
        emoji: '🎯', type: 'consistency', target: 10, current: Math.min(s.totalSessions, 10),
        unit: 'sessions', unlocked: true, completed: s.totalSessions >= 10,
        color: '#10b981', reward: 'Rookie Badge',
      },
      {
        id: 'sessions_30', title: 'Dedicated', desc: 'Complete 30 workout sessions',
        emoji: '🏅', type: 'consistency', target: 30, current: Math.min(s.totalSessions, 30),
        unit: 'sessions', unlocked: s.totalSessions >= 10, completed: s.totalSessions >= 30,
        color: '#6366f1', reward: 'Dedicated Badge',
      },
      {
        id: 'sessions_100', title: 'Century Club', desc: 'Complete 100 workout sessions',
        emoji: '💯', type: 'consistency', target: 100, current: Math.min(s.totalSessions, 100),
        unit: 'sessions', unlocked: s.totalSessions >= 30, completed: s.totalSessions >= 100,
        color: '#f59e0b', reward: 'Century Badge',
      },

      // === PR CHALLENGES (dynamic based on current PR) ===
      ...(chestPR ? [{
        id: 'pr_chest', title: 'Chest Dominator',
        desc: `Beat your Chest PR — ${chestPR.name} > ${chestPR.weight}${chestPR.unit}`,
        emoji: '🏋️', type: 'pr' as const,
        target: Math.round(chestPR.weight * 1.1 * 2) / 2, // +10% rounded to 0.5
        current: chestPR.weight,
        unit: chestPR.unit, unlocked: true,
        completed: false, // always a future goal
        color: MUSCLE_GROUP_COLORS['Chest'], reward: 'Chest King Badge', muscle: 'Chest' as MuscleGroup,
      }] : []),
      ...(backPR ? [{
        id: 'pr_back', title: 'Back Destroyer',
        desc: `Beat your Back PR — ${backPR.name} > ${backPR.weight}${backPR.unit}`,
        emoji: '🔙', type: 'pr' as const,
        target: Math.round(backPR.weight * 1.1 * 2) / 2,
        current: backPR.weight,
        unit: backPR.unit, unlocked: true,
        completed: false,
        color: MUSCLE_GROUP_COLORS['Back'], reward: 'Back King Badge', muscle: 'Back' as MuscleGroup,
      }] : []),
      ...(legPR ? [{
        id: 'pr_leg', title: 'Leg Day Hero',
        desc: `Beat your Leg PR — ${legPR.name} > ${legPR.weight}${legPR.unit}`,
        emoji: '🦵', type: 'pr' as const,
        target: Math.round(legPR.weight * 1.1 * 2) / 2,
        current: legPR.weight,
        unit: legPR.unit, unlocked: true,
        completed: false,
        color: MUSCLE_GROUP_COLORS['Leg'], reward: 'Leg Day Badge', muscle: 'Leg' as MuscleGroup,
      }] : []),
      ...(shoulderPR ? [{
        id: 'pr_shoulder', title: 'Boulder Shoulders',
        desc: `Beat your Shoulder PR — ${shoulderPR.name} > ${shoulderPR.weight}${shoulderPR.unit}`,
        emoji: '🏔️', type: 'pr' as const,
        target: Math.round(shoulderPR.weight * 1.1 * 2) / 2,
        current: shoulderPR.weight,
        unit: shoulderPR.unit, unlocked: true,
        completed: false,
        color: MUSCLE_GROUP_COLORS['Shoulder'], reward: 'Shoulder King Badge', muscle: 'Shoulder' as MuscleGroup,
      }] : []),
      ...(bicepPR ? [{
        id: 'pr_bicep', title: 'Arm Cannon',
        desc: `Beat your Biceps PR — ${bicepPR.name} > ${bicepPR.weight}${bicepPR.unit}`,
        emoji: '💪', type: 'pr' as const,
        target: Math.round(bicepPR.weight * 1.1 * 2) / 2,
        current: bicepPR.weight,
        unit: bicepPR.unit, unlocked: true,
        completed: false,
        color: MUSCLE_GROUP_COLORS['Biceps'], reward: 'Arm Cannon Badge', muscle: 'Biceps' as MuscleGroup,
      }] : []),
      ...(tricepPR ? [{
        id: 'pr_tricep', title: 'Tricep Terror',
        desc: `Beat your Triceps PR — ${tricepPR.name} > ${tricepPR.weight}${tricepPR.unit}`,
        emoji: '🔱', type: 'pr' as const,
        target: Math.round(tricepPR.weight * 1.1 * 2) / 2,
        current: tricepPR.weight,
        unit: tricepPR.unit, unlocked: true,
        completed: false,
        color: MUSCLE_GROUP_COLORS['Triceps'], reward: 'Tricep Terror Badge', muscle: 'Triceps' as MuscleGroup,
      }] : []),
    ]
  }

  const completed = challenges.filter(c => c.completed)
  const active = challenges.filter(c => !c.completed && c.unlocked)
  const locked = challenges.filter(c => !c.unlocked)

  if (loading) return (
    <div className="px-4 pt-6 flex items-center justify-center py-20">
      <div className="text-center">
        <div className="text-4xl mb-3">🏆</div>
        <p className="text-gray-400 text-sm">Loading challenges...</p>
      </div>
    </div>
  )

  return (
    <div className="px-4 pt-6 pb-8">
      <div className="mb-4">
        <h1 className="text-xl font-bold text-gray-900">Challenges</h1>
        <p className="text-sm text-gray-500">Push your limits. Earn your badges.</p>
      </div>

      {/* Summary */}
      <Card className="border-0 shadow-sm bg-gradient-to-r from-gray-900 to-gray-700 text-white mb-5">
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <p className="text-xs opacity-60">Completed</p>
            <p className="text-3xl font-bold">{completed.length}<span className="text-lg opacity-60">/{challenges.length}</span></p>
            <p className="text-xs opacity-60 mt-0.5">challenges done</p>
          </div>
          <div className="text-right">
            <div className="flex gap-1 justify-end mb-1">
              {completed.slice(0, 5).map(c => (
                <span key={c.id} className="text-xl">{c.emoji}</span>
              ))}
            </div>
            <p className="text-xs opacity-60">{active.length} in progress</p>
          </div>
        </CardContent>
      </Card>

      {/* Active Challenges */}
      {active.length > 0 && (
        <div className="mb-5">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-yellow-500" />
            <p className="text-sm font-semibold text-gray-700">In Progress</p>
            <Badge className="text-xs bg-yellow-100 text-yellow-700 border-0">{active.length}</Badge>
          </div>
          <div className="space-y-3">
            {active.map(c => (
              <ChallengeCard key={c.id} challenge={c} />
            ))}
          </div>
        </div>
      )}

      {/* Completed */}
      {completed.length > 0 && (
        <div className="mb-5">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <p className="text-sm font-semibold text-gray-700">Completed</p>
            <Badge className="text-xs bg-green-100 text-green-700 border-0">{completed.length}</Badge>
          </div>
          <div className="space-y-3">
            {completed.map(c => (
              <ChallengeCard key={c.id} challenge={c} />
            ))}
          </div>
        </div>
      )}

      {/* Locked */}
      {locked.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Lock className="w-4 h-4 text-gray-400" />
            <p className="text-sm font-semibold text-gray-500">Locked</p>
          </div>
          <div className="space-y-3">
            {locked.map(c => (
              <ChallengeCard key={c.id} challenge={c} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function ChallengeCard({ challenge: c }: { challenge: Challenge }) {
  const pct = Math.min(Math.round((c.current / c.target) * 100), 100)
  const isVolume = c.type === 'volume'
  const displayCurrent = isVolume ? c.current.toLocaleString() : c.current
  const displayTarget = isVolume ? c.target.toLocaleString() : c.target

  return (
    <Card className={`border-0 shadow-sm overflow-hidden ${c.completed ? 'opacity-90' : ''} ${!c.unlocked ? 'opacity-50' : ''}`}>
      <div className="h-1" style={{ backgroundColor: c.completed ? '#22c55e' : c.unlocked ? c.color : '#e5e7eb' }} />
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">{c.emoji}</span>
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-bold text-gray-800">{c.title}</p>
                {c.completed && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                {!c.unlocked && <Lock className="w-3.5 h-3.5 text-gray-400" />}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">{c.desc}</p>
            </div>
          </div>
          {c.completed && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700 shrink-0 ml-2">Done ✓</span>
          )}
        </div>

        {c.type !== 'pr' && (
          <>
            <div className="flex justify-between text-xs text-gray-500 mb-1">
              <span>{displayCurrent} {c.unit}</span>
              <span>{displayTarget} {c.unit}</span>
            </div>
            <Progress value={pct} className="h-2" style={{ '--progress-color': c.color } as any} />
            <p className="text-xs font-semibold mt-1" style={{ color: c.color }}>{pct}%</p>
          </>
        )}

        {c.type === 'pr' && (
          <div className="mt-2 flex items-center justify-between rounded-xl px-3 py-2" style={{ backgroundColor: `${c.color}12` }}>
            <div>
              <p className="text-xs text-gray-500">Current PR</p>
              <p className="text-sm font-bold" style={{ color: c.color }}>{c.current} {c.unit}</p>
            </div>
            <TrendingUp className="w-4 h-4 mx-2 text-gray-300" />
            <div className="text-right">
              <p className="text-xs text-gray-500">Target</p>
              <p className="text-sm font-bold text-gray-700">{c.target} {c.unit}</p>
            </div>
            <div className="ml-3 text-right">
              <p className="text-xs text-gray-400">Need</p>
              <p className="text-xs font-bold text-orange-500">+{(c.target - c.current).toFixed(1)} {c.unit}</p>
            </div>
          </div>
        )}

        <div className="flex items-center gap-1 mt-2">
          <Star className="w-3 h-3 text-yellow-400" />
          <p className="text-xs text-gray-400">{c.reward}</p>
        </div>
      </CardContent>
    </Card>
  )
}
