'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useUser } from '@/components/layout/UserProvider'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { MUSCLE_GROUP_COLORS } from '@/lib/constants'
import { MuscleGroup } from '@/types'
import { format, startOfMonth, endOfMonth, startOfWeek, subWeeks, subDays, subMonths } from 'date-fns'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { TrendingUp, TrendingDown, AlertTriangle, Trophy, Zap, Target, Flame, Calendar, Clock } from 'lucide-react'

const COUNTERWEIGHT = ['Assisted Dip', 'Assisted Dip Machine', 'Pull Up Assistance Machine']
const isCW = (name: string) => COUNTERWEIGHT.includes(name)

type PREntry = { name: string; weight: number; unit: string; date: string }

export default function AnalyticsPage() {
  const { userId } = useUser()
  const [data, setData] = useState({
    totalWorkoutsMonth: 0,
    avgWorkoutsPerWeek: 0,
    streak: 0,
    totalVolume: 0,
    volumeGrowth: 0,
    weeklyData: [] as { week: string; count: number; volume: number }[],
    muscleDistribution: [] as { muscle: string; count: number }[],
    topPRs: [] as PREntry[],
    neglectedMuscles: [] as string[],
    muscleBalance: null as { push: number; pull: number; legs: number } | null,
    bestWeek: null as { week: string; volume: number; count: number } | null,
    consistencyScore: 0,
    avgRestDays: 0,
    thisWeekVolume: 0,
    lastWeekVolume: 0,
    thisMonthSessions: 0,
    lastMonthSessions: 0,
    longestStreak: 0,
  })

  useEffect(() => {
    if (!userId) return
    const supabase = createClient()
    const today = new Date()

    async function load() {
      const [sessionsRes, logsRes] = await Promise.all([
        supabase.from('workout_sessions').select('id, date').eq('user_id', userId).order('date'),
        supabase.from('exercise_logs').select('exercise_name, muscle_group, weight, unit, sets, reps, created_at').eq('user_id', userId),
      ])

      const allSessions = sessionsRes.data || []
      const allLogs = logsRes.data || []
      const todayStr = format(today, 'yyyy-MM-dd')

      // Month stats
      const monthStart = format(startOfMonth(today), 'yyyy-MM-dd')
      const monthEnd = format(endOfMonth(today), 'yyyy-MM-dd')
      const prevMonthStart = format(startOfMonth(subMonths(today, 1)), 'yyyy-MM-dd')
      const prevMonthEnd = format(endOfMonth(subMonths(today, 1)), 'yyyy-MM-dd')
      const monthSessions = allSessions.filter((s: any) => s.date >= monthStart && s.date <= monthEnd)
      const lastMonthSessions = allSessions.filter((s: any) => s.date >= prevMonthStart && s.date <= prevMonthEnd)

      // Muscle distribution
      const muscleCount: Record<string, number> = {}
      allLogs.forEach((l: any) => {
        if (l.muscle_group) muscleCount[l.muscle_group] = (muscleCount[l.muscle_group] || 0) + 1
      })
      const muscleDistribution = Object.entries(muscleCount).map(([muscle, count]) => ({ muscle, count })).sort((a, b) => b.count - a.count)

      // Total volume (exclude counterweight)
      const totalVolume = Math.round(allLogs.filter((l: any) => !isCW(l.exercise_name)).reduce((a: number, l: any) => a + l.weight * l.sets * l.reps, 0))

      // Weekly data (last 8 weeks)
      const weeklyData = []
      for (let i = 7; i >= 0; i--) {
        const wStart = format(startOfWeek(subWeeks(today, i)), 'yyyy-MM-dd')
        const wEnd = format(startOfWeek(subWeeks(today, i - 1)), 'yyyy-MM-dd')
        const wSessions = allSessions.filter((s: any) => s.date >= wStart && s.date < wEnd)
        const wLogs = allLogs.filter((l: any) => {
          const d = l.created_at?.split('T')[0]
          return d >= wStart && d < wEnd && !isCW(l.exercise_name)
        })
        const volume = Math.round(wLogs.reduce((a: number, l: any) => a + l.weight * l.sets * l.reps, 0))
        weeklyData.push({ week: `W${8 - i}`, count: wSessions.length, volume })
      }

      // This week vs last week volume
      const thisWeekStart = format(startOfWeek(today), 'yyyy-MM-dd')
      const lastWeekStart = format(startOfWeek(subWeeks(today, 1)), 'yyyy-MM-dd')
      const thisWeekVolume = Math.round(allLogs.filter((l: any) => {
        const d = l.created_at?.split('T')[0]; return d >= thisWeekStart && !isCW(l.exercise_name)
      }).reduce((a: number, l: any) => a + l.weight * l.sets * l.reps, 0))
      const lastWeekVolume = Math.round(allLogs.filter((l: any) => {
        const d = l.created_at?.split('T')[0]; return d >= lastWeekStart && d < thisWeekStart && !isCW(l.exercise_name)
      }).reduce((a: number, l: any) => a + l.weight * l.sets * l.reps, 0))

      const avgWorkoutsPerWeek = weeklyData.slice(-4).reduce((a, b) => a + b.count, 0) / 4

      // Current streak
      const sessionDates = new Set(allSessions.map((s: any) => s.date))
      let currentStreak = 0
      let checkDate = new Date()
      if (!sessionDates.has(todayStr)) checkDate = subDays(checkDate, 1)
      while (true) {
        const d = format(checkDate, 'yyyy-MM-dd')
        if (sessionDates.has(d)) { currentStreak++; checkDate = subDays(checkDate, 1) } else break
      }

      // Longest streak ever
      const sortedDates = allSessions.map((s: any) => s.date).sort()
      let longestStreak = 0, tempStreak = 1
      for (let i = 1; i < sortedDates.length; i++) {
        const diff = (new Date(sortedDates[i]).getTime() - new Date(sortedDates[i - 1]).getTime()) / 86400000
        if (diff === 1) { tempStreak++; longestStreak = Math.max(longestStreak, tempStreak) }
        else tempStreak = 1
      }
      if (sortedDates.length === 1) longestStreak = 1

      // PRs (counterweight: lowest = best)
      const exPR: Record<string, PREntry> = {}
      allLogs.forEach((l: any) => {
        const cw = isCW(l.exercise_name)
        if (!exPR[l.exercise_name]) {
          exPR[l.exercise_name] = { name: l.exercise_name, weight: l.weight, unit: l.unit, date: l.created_at?.split('T')[0] || '' }
        } else {
          const better = cw ? l.weight < exPR[l.exercise_name].weight : l.weight > exPR[l.exercise_name].weight
          if (better) exPR[l.exercise_name] = { name: l.exercise_name, weight: l.weight, unit: l.unit, date: l.created_at?.split('T')[0] || '' }
        }
      })
      const regularPRs = Object.values(exPR).filter(e => !isCW(e.name)).sort((a, b) => b.weight - a.weight).slice(0, 3)
      const cwPRs = Object.values(exPR).filter(e => isCW(e.name)).sort((a, b) => a.weight - b.weight).slice(0, 1)
      const topPRs = [...regularPRs, ...cwPRs].slice(0, 4)

      // Volume growth this vs last month
      const thisVol = allLogs.filter((l: any) => { const d = l.created_at?.split('T')[0] || ''; return d >= monthStart && d <= monthEnd && !isCW(l.exercise_name) }).reduce((a: number, l: any) => a + l.weight * l.sets * l.reps, 0)
      const lastVol = allLogs.filter((l: any) => { const d = l.created_at?.split('T')[0] || ''; return d >= prevMonthStart && d <= prevMonthEnd && !isCW(l.exercise_name) }).reduce((a: number, l: any) => a + l.weight * l.sets * l.reps, 0)
      const volumeGrowth = lastVol > 0 ? Math.round(((thisVol - lastVol) / lastVol) * 100) : 0

      // Avg rest days
      const recentDates = allSessions.slice(-30).map((s: any) => s.date).sort()
      let totalGap = 0
      for (let i = 1; i < recentDates.length; i++) {
        totalGap += (new Date(recentDates[i]).getTime() - new Date(recentDates[i - 1]).getTime()) / 86400000 - 1
      }
      const avgRestDays = recentDates.length > 1 ? Math.round((totalGap / (recentDates.length - 1)) * 10) / 10 : 0

      // Neglected muscles (last 14 days)
      const cutoff14 = format(subDays(today, 14), 'yyyy-MM-dd')
      const recentMG = new Set(allLogs.filter((l: any) => (l.created_at?.split('T')[0] || '') >= cutoff14).map((l: any) => l.muscle_group).filter(Boolean))
      const allMuscles: MuscleGroup[] = ['Chest', 'Back', 'Shoulder', 'Leg', 'Biceps', 'Triceps']
      const neglectedMuscles = allMuscles.filter(m => !recentMG.has(m))

      // Push/Pull/Legs balance
      const push = ['Chest', 'Shoulder', 'Triceps'].reduce((a, m) => a + (muscleCount[m] || 0), 0)
      const pull = ['Back', 'Biceps'].reduce((a, m) => a + (muscleCount[m] || 0), 0)
      const legs = muscleCount['Leg'] || 0
      const muscleBalance = (push + pull + legs) > 0 ? { push, pull, legs } : null

      // Best week
      const bestWeekEntry = [...weeklyData].sort((a, b) => b.volume - a.volume)[0]
      const bestWeek = bestWeekEntry?.volume > 0 ? bestWeekEntry : null

      // Consistency score
      const consistencyScore = Math.round((weeklyData.filter(w => w.count > 0).length / 8) * 100)

      setData({
        totalWorkoutsMonth: monthSessions.length, avgWorkoutsPerWeek, streak: currentStreak,
        totalVolume, volumeGrowth, weeklyData, muscleDistribution, topPRs, neglectedMuscles,
        muscleBalance, bestWeek, consistencyScore, avgRestDays, thisWeekVolume, lastWeekVolume,
        thisMonthSessions: monthSessions.length, lastMonthSessions: lastMonthSessions.length,
        longestStreak,
      })
    }
    load()
  }, [userId])

  const balanceTotal = data.muscleBalance ? data.muscleBalance.push + data.muscleBalance.pull + data.muscleBalance.legs : 0
  const weekVolumeChange = data.lastWeekVolume > 0 ? Math.round(((data.thisWeekVolume - data.lastWeekVolume) / data.lastWeekVolume) * 100) : null

  return (
    <div className="px-4 pt-6 pb-8">
      <div className="mb-4">
        <h1 className="text-xl font-bold text-gray-900">Analytics</h1>
        <p className="text-sm text-gray-500">Your fitness insights</p>
      </div>

      {/* Top 4 stats */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <StatCard label="This Month" value={`${data.totalWorkoutsMonth} sessions`} emoji="📅" color="bg-blue-50 text-blue-600" />
        <StatCard label="Avg / Week" value={`${data.avgWorkoutsPerWeek.toFixed(1)} sessions`} emoji="📊" color="bg-purple-50 text-purple-600" />
        <StatCard label="Current Streak" value={`${data.streak} days`} emoji="🔥" color="bg-orange-50 text-orange-600" />
        <StatCard label="Longest Streak" value={`${data.longestStreak} days`} emoji="⚡" color="bg-yellow-50 text-yellow-600" />
      </div>

      {/* This week vs last week */}
      <Card className="border-0 shadow-sm mb-4">
        <CardContent className="p-4">
          <p className="text-xs font-semibold text-gray-500 mb-3 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-orange-400" /> This Week vs Last Week
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400">This week</p>
              <p className="text-lg font-bold text-gray-900">{data.thisWeekVolume.toLocaleString()}</p>
              <p className="text-xs text-gray-400">kg volume</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400">Last week</p>
              <p className="text-lg font-bold text-gray-900">{data.lastWeekVolume.toLocaleString()}</p>
              <p className="text-xs text-gray-400">kg volume</p>
            </div>
          </div>
          {weekVolumeChange !== null && (
            <div className={`mt-2 flex items-center gap-1.5 text-sm font-semibold ${weekVolumeChange >= 0 ? 'text-green-600' : 'text-red-500'}`}>
              {weekVolumeChange >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              {weekVolumeChange >= 0 ? '+' : ''}{weekVolumeChange}% vs last week
            </div>
          )}
        </CardContent>
      </Card>

      {/* Month comparison */}
      <Card className="border-0 shadow-sm mb-4">
        <CardContent className="p-4">
          <p className="text-xs font-semibold text-gray-500 mb-3 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-blue-400" /> Monthly Comparison
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-blue-50 rounded-xl p-3">
              <p className="text-xs text-blue-400">This month</p>
              <p className="text-lg font-bold text-blue-700">{data.thisMonthSessions}</p>
              <p className="text-xs text-blue-400">sessions</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400">Last month</p>
              <p className="text-lg font-bold text-gray-700">{data.lastMonthSessions}</p>
              <p className="text-xs text-gray-400">sessions</p>
            </div>
          </div>
          {data.volumeGrowth !== 0 && (
            <div className={`mt-2 flex items-center gap-1.5 text-sm font-semibold ${data.volumeGrowth >= 0 ? 'text-green-600' : 'text-red-500'}`}>
              {data.volumeGrowth >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              {data.volumeGrowth >= 0 ? '+' : ''}{data.volumeGrowth}% volume vs last month
            </div>
          )}
        </CardContent>
      </Card>

      {/* Consistency + Rest */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 mb-2">
              <Target className="w-4 h-4 text-teal-500" />
              <p className="text-xs font-semibold text-gray-500">Consistency</p>
            </div>
            <p className="text-2xl font-bold text-teal-600">{data.consistencyScore}%</p>
            <div className="h-1.5 bg-gray-100 rounded-full mt-2 overflow-hidden">
              <div className="h-full bg-teal-400 rounded-full" style={{ width: `${data.consistencyScore}%` }} />
            </div>
            <p className="text-xs text-gray-400 mt-1">last 8 weeks</p>
          </CardContent>
        </Card>
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 mb-2">
              <Clock className="w-4 h-4 text-sky-500" />
              <p className="text-xs font-semibold text-gray-500">Avg Rest</p>
            </div>
            <p className="text-2xl font-bold text-sky-600">{data.avgRestDays}</p>
            <p className="text-xs text-gray-400 mt-1">days between sessions</p>
            <p className="text-xs text-gray-400">{data.avgRestDays <= 1 ? '💪 High freq' : data.avgRestDays <= 2 ? '✅ Good balance' : '⚠️ Train more'}</p>
          </CardContent>
        </Card>
      </div>

      {/* Neglected muscles */}
      {data.neglectedMuscles.length > 0 && (
        <Card className="border-0 shadow-sm mb-4" style={{ borderLeft: '4px solid #f59e0b' }}>
          <CardContent className="p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-gray-800">Not trained in 14 days</p>
              <p className="text-xs text-gray-500 mt-0.5">{data.neglectedMuscles.join(', ')}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Top PRs */}
      {data.topPRs.length > 0 && (
        <Card className="border-0 shadow-sm mb-4">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-yellow-500" /> Personal Records
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 space-y-2">
            {data.topPRs.map((pr, i) => (
              <div key={pr.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-400 w-4">{i + 1}</span>
                  <div>
                    <p className="text-sm font-medium text-gray-800">{pr.name}</p>
                    {pr.date && <p className="text-xs text-gray-400">{format(new Date(pr.date + 'T00:00:00'), 'dd MMM yyyy')}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {isCW(pr.name) && <span className="text-xs text-gray-400">lowest</span>}
                  <span className="text-sm font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
                    {pr.weight} {pr.unit}
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Push/Pull/Legs balance */}
      {data.muscleBalance && balanceTotal > 0 && (
        <Card className="border-0 shadow-sm mb-4">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-purple-500" /> Push / Pull / Legs Balance
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4 space-y-2">
            {[
              { label: 'Push (Chest, Shoulder, Triceps)', value: data.muscleBalance.push, color: '#ef4444' },
              { label: 'Pull (Back, Biceps)', value: data.muscleBalance.pull, color: '#3b82f6' },
              { label: 'Legs', value: data.muscleBalance.legs, color: '#00BFA5' },
            ].map(({ label, value, color }) => {
              const pct = Math.round((value / balanceTotal) * 100)
              return (
                <div key={label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-600">{label}</span>
                    <span className="font-semibold text-gray-700">{pct}%</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                  </div>
                </div>
              )
            })}
            {data.muscleBalance.legs / balanceTotal < 0.15 && <p className="text-xs text-amber-600">⚠️ Don't skip leg day!</p>}
            {data.muscleBalance.pull / balanceTotal < 0.25 && <p className="text-xs text-amber-600">⚠️ Pull volume is low</p>}
          </CardContent>
        </Card>
      )}

      {/* Weekly chart */}
      {data.weeklyData.length > 0 && (
        <Card className="border-0 shadow-sm mb-4">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-gray-700">Weekly Sessions (last 8 weeks)</CardTitle>
          </CardHeader>
          <CardContent className="px-2 pb-4">
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={data.weeklyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="week" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="count" fill="#00BFA5" radius={[4, 4, 0, 0]} name="Sessions" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Muscle distribution */}
      {data.muscleDistribution.length > 0 && (
        <Card className="border-0 shadow-sm mb-4">
          <CardHeader className="pb-2 pt-4 px-4">
            <CardTitle className="text-sm font-semibold text-gray-700">Muscle Group Distribution</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-2">
            {data.muscleDistribution.map(({ muscle, count }) => {
              const total = data.muscleDistribution.reduce((a, b) => a + b.count, 0)
              const pct = Math.round((count / total) * 100)
              const color = MUSCLE_GROUP_COLORS[muscle as MuscleGroup] || '#6b7280'
              return (
                <div key={muscle}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-gray-700">{muscle}</span>
                    <span className="text-gray-500">{count} sets · {pct}%</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Best week */}
      {data.bestWeek && (
        <Card className="border-0 shadow-sm mb-4">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-50 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-yellow-500" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Best Week ({data.bestWeek.week})</p>
              <p className="font-bold text-sm text-gray-900">
                {data.bestWeek.volume.toLocaleString()} kg
                <span className="text-gray-400 font-normal ml-1">· {data.bestWeek.count} sessions</span>
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function StatCard({ label, value, emoji, color }: { label: string; value: string; emoji: string; color: string }) {
  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="p-4">
        <div className={`w-9 h-9 ${color} rounded-xl flex items-center justify-center mb-2 text-lg`}>{emoji}</div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="font-bold text-gray-900 text-sm mt-0.5">{value}</p>
      </CardContent>
    </Card>
  )
}
