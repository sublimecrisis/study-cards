import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { exportBackup, restoreBackup } from '../backup'
import { enableAppBadge } from '../appBadge'
import { getTheme, setTheme, THEMES, type ThemeId } from '../theme'
import { db } from '../db'
import { getSettings, saveSettings } from '../stats'
import { sendCode, setPassword, signInWithPassword, signOut, verifyCode } from '../cloud'
import { resetCursors, syncNow, useSyncStatus } from '../sync'
import { download } from '../util'

function SetPasswordForm() {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = pw.length >= 8 && pw === pw2
  return (
    <form
      className="pw-form"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        try {
          await setPassword(pw)
          setPw('')
          setPw2('')
          setMsg('✓ Password saved. Use it to sign in on your other devices.')
        } catch (er) {
          setMsg(er instanceof Error ? er.message : String(er))
        } finally {
          setBusy(false)
        }
      }}
    >
      <p className="small">
        <b>Password for your other devices</b> — set one here, save it in your password manager, then sign in on your
        iPhone with your email + this password.
      </p>
      <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (8+ characters)" />
      <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Type it again" />
      <button className="btn" disabled={!ok || busy}>
        {busy ? 'Saving…' : 'Save password'}
      </button>
      {pw2 && pw !== pw2 && <span className="error small">Passwords don't match</span>}
      {msg && <span className="small">{msg}</span>}
    </form>
  )
}

function CloudSync() {
  const s = useSyncStatus()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'password' | 'email' | 'code'>('password')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await f()
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      setErr(
        /invalid login credentials/i.test(m)
          ? "Email or password didn't match. If you haven't set a password yet, do that first in Settings on a device that's already signed in."
          : /expired|invalid/i.test(m)
            ? 'That link or code has expired or was already used (each one works once). Tap "Send a new sign-in email" and use the newest email.'
            : /rate|security purposes|seconds/i.test(m)
              ? `${m} — Supabase limits how often emails can be sent; wait a while and try again.`
              : m,
      )
    } finally {
      setBusy(false)
    }
  }

  if (s.state !== 'signed-out')
    return (
      <section className="panel">
        <h2>Cloud sync</h2>
        <p>
          Signed in as <b>{s.email}</b>
        </p>
        <p className="muted small">
          {s.state === 'syncing'
            ? 'Syncing…'
            : s.state === 'error'
              ? `⚠ ${s.message}`
              : s.lastSync
                ? `Last synced ${new Date(s.lastSync).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${s.pushed || s.pulled ? ` · sent ${s.pushed}, received ${s.pulled}` : ''}`
                : 'Waiting to sync'}
        </p>
        <p className="muted small">Syncs automatically when you make changes, open the app, or come back online.</p>
        <div className="actions">
          <button className="btn primary" onClick={() => syncNow()} disabled={s.state === 'syncing'}>
            Sync now
          </button>
          <button className="btn" onClick={() => signOut()}>
            Sign out
          </button>
        </div>
        <SetPasswordForm />
      </section>
    )

  return (
    <section className="panel">
      <h2>Cloud sync</h2>
      <p className="muted">Sign in to keep your cards and progress in sync between your iPhone and computer.</p>
      {step === 'password' && (
        <>
          <form
            className="pw-form"
            onSubmit={(e) => {
              e.preventDefault()
              // Read the fields directly: iOS password autofill often fills them without
              // firing change events, so React state can still be empty here.
              const f = new FormData(e.currentTarget)
              const em = String(f.get('email') ?? '').trim()
              const pw = String(f.get('password') ?? '')
              if (!em.includes('@') || !pw) return setErr('Enter your email and password.')
              setEmail(em)
              run(() => signInWithPassword(em, pw))
            }}
          >
            <input name="email" type="email" autoComplete="username" defaultValue={email} placeholder="Email" />
            <input name="password" type="password" autoComplete="current-password" placeholder="Password" />
            <button className="btn primary" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <button className="btn link small" onClick={() => (setStep('email'), setErr(''))}>
            No password yet? Sign in with an email link instead
          </button>
        </>
      )}
      {step === 'email' && (
        <>
          <form className="row-form" onSubmit={(e) => (e.preventDefault(), run(async () => (await sendCode(email), setStep('code'))))}>
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" required />
            <button className="btn primary" disabled={busy || !email.includes('@')}>
              {busy ? 'Sending…' : 'Email me a link'}
            </button>
          </form>
          <div className="actions">
            <button className="btn link small" onClick={() => setStep('code')}>
              Already have a sign-in email? Paste its link
            </button>
            <button className="btn link small" onClick={() => (setStep('password'), setErr(''))}>
              Back to password sign-in
            </button>
          </div>
        </>
      )}
      {step === 'code' && (
        <>
          <p className="small">
            Check <b>{email || 'your email'}</b> (Gmail may put it in Updates or Spam). <b>On a computer:</b> right-click the
            link → Copy link address, then paste it here. On iPhone, long-pressing the link uses it up — use password
            sign-in there instead.
          </p>
          <form className="row-form" onSubmit={(e) => (e.preventDefault(), run(() => verifyCode(email, code)))}>
            <input autoComplete="one-time-code" autoCapitalize="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste the link (or code)" />
            <button className="btn primary" disabled={busy || code.trim().length < 6}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
          </form>
          <button className="btn link small" onClick={() => (setStep('email'), setCode(''), setErr(''))}>
            Send a new sign-in email
          </button>
        </>
      )}
      {err && <p className="error small">{err}</p>}
    </section>
  )
}

function DailyReminder() {
  const [time, setTime] = useState(() => {
    try {
      return localStorage.getItem('study-cards:reminder') ?? '1900'
    } catch {
      return '1900'
    }
  })
  const times = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}${i % 2 ? '30' : '00'}`)
  const label = (t: string) => new Date(2000, 0, 1, Number(t.slice(0, 2)), Number(t.slice(2))).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const add = () => {
    try {
      localStorage.setItem('study-cards:reminder', time)
    } catch {
      /* fine */
    }
    window.open(`./reminders/study-${time}.ics`, '_blank')
  }
  return (
    <section className="panel">
      <h2>Daily reminder</h2>
      <p className="muted small">
        Adds a repeating event with an alert to your phone's Calendar; tapping the alert's link opens Study Cards. (iPhone web apps can't
        send their own scheduled notifications.)
      </p>
      <div className="row-form">
        <select value={time} onChange={(e) => setTime(e.target.value)}>
          {times.map((t) => (
            <option key={t} value={t}>
              {label(t)}
            </option>
          ))}
        </select>
        <button className="btn primary" onClick={add}>
          Add to Calendar
        </button>
      </div>
      <p className="muted small">
        On iPhone: tap <b>Add to Calendar</b> on the screen that opens. To change the time later, delete the old "Study Cards" event in
        Calendar and add a new one.
      </p>
    </section>
  )
}

function StudySettings() {
  const s = useLiveQuery(getSettings)
  if (!s) return null
  const num = (v: string) => Math.max(1, Math.min(500, Math.round(Number(v) || 1)))
  return (
    <section className="panel">
      <h2>Study</h2>
      <div className="form-grid">
        <label>
          Daily goal (cards per day)
          <input type="number" min={1} max={500} defaultValue={s.dailyGoal} onBlur={(e) => saveSettings({ dailyGoal: num(e.target.value) })} />
        </label>
        <label>
          New cards per day in Review
          <input type="number" min={1} max={500} defaultValue={s.newPerDay} onBlur={(e) => saveSettings({ newPerDay: num(e.target.value) })} />
        </label>
      </div>
      <p className="muted small">
        Review mixes due cards with up to this many never-studied cards each day. Learn mode and quizzes aren't limited.
      </p>
    </section>
  )
}

function ThemePicker() {
  const [cur, setCur] = useState<ThemeId>(getTheme)
  return (
    <section className="panel">
      <h2>Theme</h2>
      <div className="theme-grid">
        {THEMES.map((t) => (
          <button
            key={t.id}
            className={`theme-option ${cur === t.id ? 'on' : ''}`}
            onClick={() => {
              setTheme(t.id)
              setCur(t.id)
            }}
          >
            <span className="theme-swatch">
              {t.swatch.map((c) => (
                <span key={c} style={{ background: c }} />
              ))}
            </span>
            {t.name}
            {cur === t.id && ' ✓'}
          </button>
        ))}
      </div>
      <p className="muted small">Saved on this device.</p>
    </section>
  )
}

function IconBadge() {
  const [msg, setMsg] = useState('')
  return (
    <section className="panel">
      <h2>App icon badge</h2>
      <p className="muted small">Show the number of cards due as a red badge on the Study Cards icon, like unread messages.</p>
      <button className="btn" onClick={async () => setMsg(await enableAppBadge())}>
        Show due count on icon
      </button>
      {msg && <p className="small">{msg}</p>}
    </section>
  )
}

function FeedGifs() {
  const s = useLiveQuery(getSettings)
  const [draft, setDraft] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  if (!s) return null
  const value = draft ?? s.giphyKey
  const save = async () => {
    await saveSettings({ giphyKey: value.trim() })
    setDraft(null)
    setSaved(true)
  }
  return (
    <section className="panel">
      <h2>Scroll feed GIFs</h2>
      <p className="muted small">
        Cards without a picture show moving emoji. Add a free Giphy key and about one in three also shows a GIF about its
        topic, plus a reward GIF when your combo multiplier kicks in. Get a key at{' '}
        <a href="https://developers.giphy.com/dashboard/" target="_blank" rel="noreferrer">developers.giphy.com</a> (Create an
        App → API). It syncs to your other devices.
      </p>
      <div className="row-form">
        <input
          type="text"
          aria-label="Giphy API key"
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste your Giphy key"
          value={value}
          onChange={(e) => {
            setDraft(e.target.value)
            setSaved(false)
          }}
          onBlur={() => draft !== null && void save()}
        />
        <button className="btn primary" onClick={() => void save()}>
          Save
        </button>
      </div>
      {saved ? (
        <p className="small">Saved ✓</p>
      ) : (
        s.giphyKey && draft === null && <p className="muted small">Key saved ✓ GIFs are on.</p>
      )}
      <label className="check-row">
        <input type="checkbox" checked={!!s.spicy} onChange={(e) => void saveSettings({ spicy: e.target.checked })} />
        <span>
          🌶 Spicy surprises in Scroll <span className="muted small">(bikini and swimsuit GIFs and photos, adults only, no nudity; blurred until you tap. Off by default. Needs the Giphy key and/or the Unsplash key below.)</span>
        </span>
      </label>
      <UnsplashKey />
    </section>
  )
}

function UnsplashKey() {
  const s = useLiveQuery(getSettings)
  const [draft, setDraft] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  if (!s) return null
  const value = draft ?? s.unsplashKey ?? ''
  const save = async () => {
    await saveSettings({ unsplashKey: value.trim() })
    setDraft(null)
    setSaved(true)
  }
  return (
    <>
      <p className="muted small">
        Optional: an Unsplash key adds photos to spicy surprises (professional photographers and models, Unsplash's strict
        safe search). Get a free key at{' '}
        <a href="https://unsplash.com/oauth/applications" target="_blank" rel="noreferrer">unsplash.com/developers</a> (New
        Application → copy the Access Key).
      </p>
      <div className="row-form">
        <input
          type="text"
          aria-label="Unsplash access key"
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste your Unsplash Access Key"
          value={value}
          onChange={(e) => {
            setDraft(e.target.value)
            setSaved(false)
          }}
          onBlur={() => draft !== null && void save()}
        />
        <button className="btn primary" onClick={() => void save()}>
          Save
        </button>
      </div>
      {saved ? <p className="small">Saved ✓</p> : s.unsplashKey && draft === null && <p className="muted small">Unsplash key saved ✓</p>}
    </>
  )
}

export default function SettingsPage() {
  const [usage, setUsage] = useState('')
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsage(`${((e.usage ?? 0) / 1e6).toFixed(1)} MB used`))
    navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  const backup = async () => {
    const day = new Date().toISOString().slice(0, 10)
    download(`study-cards-backup-${day}.json`, await exportBackup(), 'application/json')
    setMsg('Backup downloaded.')
  }
  const restore = async (file?: File) => {
    if (!file) return
    try {
      const n = await restoreBackup(await file.text())
      setMsg(`Restored: ${n} records added or updated (newer copies on this device were kept).`)
    } catch (e) {
      setMsg(String(e instanceof Error ? e.message : e))
    }
  }
  const wipe = async () => {
    if (prompt('This deletes every course, set and card on THIS device (your cloud copy is kept, and comes back if you sign in again). Type DELETE to confirm.') !== 'DELETE') return
    await db.delete()
    resetCursors()
    location.reload()
  }

  return (
    <>
      <h1>Settings</h1>

      <ThemePicker />

      <StudySettings />

      <FeedGifs />

      <IconBadge />

      <DailyReminder />

      <CloudSync />

      <section className="panel">
        <h2>Backup</h2>
        <p className="muted">One file with all courses, sets, cards and images. Restoring merges — it never overwrites newer edits.</p>
        <div className="actions">
          <button className="btn primary" onClick={backup}>
            Download backup
          </button>
          <span className="btn file-btn">
            Restore from backup
            <input type="file" accept="application/json,.json" onChange={(e) => restore(e.target.files?.[0])} />
          </span>
        </div>
        {msg && <p className="result">{msg}</p>}
      </section>

      <section className="panel">
        <h2>Storage</h2>
        <p className="muted">
          {usage || 'Usage unknown'} ·{' '}
          {persisted === null ? '' : persisted ? 'protected from automatic cleanup' : 'not yet protected from automatic cleanup'}
        </p>
        {persisted === false && (
          <button className="btn" onClick={() => navigator.storage.persist().then(setPersisted)}>
            Protect my data
          </button>
        )}
        <p className="muted small">On iPhone, add the app to your Home Screen (Share → Add to Home Screen) so iOS keeps its data.</p>
      </section>

      <p className="muted small">Version {__BUILD__}</p>

      <section className="panel">
        <h2>Danger zone</h2>
        <button className="btn danger" onClick={wipe}>
          Delete everything on this device
        </button>
      </section>
    </>
  )
}
