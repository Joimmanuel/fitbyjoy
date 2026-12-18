'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { toast } from 'sonner'
import { Dumbbell, Loader2 } from 'lucide-react'

export default function ResetPasswordPage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ password: '', confirm: '' })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (form.password !== form.confirm) {
      toast.error('Password tidak cocok')
      return
    }
    if (form.password.length < 6) {
      toast.error('Password minimal 6 karakter')
      return
    }
    setLoading(true)
    const { error } = await supabase.auth.updateUser({ password: form.password })
    if (error) {
      toast.error('Gagal reset password. Coba minta link baru.')
    } else {
      toast.success('Password berhasil diubah!')
      router.push('/workout')
    }
    setLoading(false)
  }

  return (
    <div className="min-h-screen flex">
      <div className="hidden sm:block w-2 bg-primary" />
      <div className="flex-1 bg-white flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mb-3 shadow-lg shadow-primary/30">
              <Dumbbell className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Joy Fit</h1>
            <p className="text-gray-400 text-sm mt-0.5">Personal Progress Tracker</p>
          </div>

          <Card className="shadow-sm border border-gray-100">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg text-gray-900">Password Baru</CardTitle>
              <CardDescription>Masukkan password baru kamu</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Password Baru</Label>
                  <Input type="password" placeholder="••••••••" value={form.password}
                    onChange={e => setForm(p => ({ ...p, password: e.target.value }))} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Konfirmasi Password</Label>
                  <Input type="password" placeholder="••••••••" value={form.confirm}
                    onChange={e => setForm(p => ({ ...p, confirm: e.target.value }))} required />
                </div>
                <Button type="submit" className="w-full font-semibold" disabled={loading}>
                  {loading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                  Simpan Password Baru
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
