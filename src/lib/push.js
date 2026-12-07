import { supabase, DEMO } from './supabase'
import { isIOS, isStandalone } from './install'

export const FUNCTION_URL = 'https://wfzxuwsvzcrmsaqokbix.supabase.co/functions/v1/lembretes'

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export function pushState() {
  if (DEMO) return localStorage.getItem('metas-demo-push') === '1' ? 'on' : 'off'
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'install' : 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' ? 'granted' : 'off'
}

export async function currentSubscription() {
  if (DEMO || !pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) || null
}

function keyBytes(b64) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export async function enablePush(userId) {
  if (DEMO) {
    localStorage.setItem('metas-demo-push', '1')
    return true
  }
  if (!pushSupported()) return false
  if ((await Notification.requestPermission()) !== 'granted') return false
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    let { data: key, error } = await supabase.rpc('vapid_public_key')
    if (error) throw error
    if (!key) {
      await fetch(FUNCTION_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {})
      key = (await supabase.rpc('vapid_public_key')).data
    }
    if (!key) throw new Error('Lembretes ainda não estão disponíveis.')
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) })
  }
  const { error } = await supabase.from('push_subscriptions').upsert({
    endpoint: sub.endpoint,
    user_id: userId,
    p256dh: b64u(sub.getKey('p256dh')),
    auth: b64u(sub.getKey('auth')),
  })
  if (error) throw error
  return true
}

export async function testPush() {
  if (DEMO) {
    if (pushSupported() && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker.getRegistration()
      reg?.showNotification('Metas com Amigos', { body: 'Assim chegam os lembretes.', icon: 'icon-192.png' })
    }
    return true
  }
  const { data } = await supabase.auth.getSession()
  const res = await fetch(FUNCTION_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
    body: JSON.stringify({ test: true }),
  })
  if (!res.ok) throw new Error('Não deu para enviar o teste agora.')
  return true
}
