'use client'

import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { toast } from 'sonner'
import { Dumbbell, Loader2, ArrowLeft } from 'lucide-react'

export default function ForgotPasswordPage() {
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [email, setEmail] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      toast.error('Gagal mengirim email. Coba lagi.')
    } else {
      setSent(true)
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
              <CardTitle className="text-lg text-gray-900">Reset Password</CardTitle>
              <CardDescription>
                {sent ? 'Cek inbox email kamu' : 'Masukkan email akun kamu'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sent ? (
                <div className="text-center space-y-4">
                  <div className="text-4xl">📬</div>
                  <p className="text-sm text-gray-600">
                    Link reset password sudah dikirim ke <span className="font-semibold text-gray-900">{email}</span>.
                    Cek inbox (atau folder spam).
                  </p>
                  <Link href="/login">
                    <Button variant="outline" className="w-full">
                      <ArrowLeft className="w-4 h-4 mr-2" /> Kembali ke Login
                    </Button>
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Email</Label>
                    <Input type="email" placeholder="you@example.com" value={email}
                      onChange={e => setEmail(e.target.value)} required />
                  </div>
                  <Button type="submit" className="w-full font-semibold" disabled={loading}>
                    {loading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                    Kirim Link Reset
                  </Button>
                  <Link href="/login">
                    <Button variant="ghost" className="w-full text-gray-500">
                      <ArrowLeft className="w-4 h-4 mr-2" /> Kembali ke Login
                    </Button>
                  </Link>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
