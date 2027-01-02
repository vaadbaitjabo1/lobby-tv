import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import { AdminCard, Field, Btn, Toggle, EmptyState } from '../AdminUI'
import { DEFAULT_CONFIG, parseConfig, parseTracks } from '../../lib/music'
import { watchScreens } from '../../lib/screenStatus'

const BUCKET = 'gallery'
const FOLDER = 'music'

// What every open lobby screen is playing right now
function Screens() {
  const [screens, setScreens] = useState(null)
  useEffect(() => watchScreens(setScreens), [])

  const note = { margin: 0, fontSize: '0.9rem', color: '#8890a4' }
  return (
    <AdminCard title="המסכים עכשיו">
      {!screens && <p style={note}>מתחבר…</p>}
      {screens && screens.length === 0 && <p style={note}>אין מסכים מחוברים כרגע.</p>}
      {screens && screens.map(screen => (
        <div key={screen.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#1e2330' }}>{screen.name}</div>
            <div style={{ fontSize: '0.8rem', color: '#8890a4' }}>
              פתוח מאז {new Date(screen.since).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}
              {screen.mb != null && ` · ירדו ${screen.mb}MB`}
            </div>
            {screen.note && <div style={{ fontSize: '0.8rem', color: '#c53030', fontWeight: 600 }}>⚠️ {screen.note}</div>}
          </div>
          <span style={{
            borderRadius: '999px', padding: '0.25rem 0.8rem', fontSize: '0.85rem', fontWeight: 600,
            background: screen.on ? '#dcfce7' : '#f4f6fa', color: screen.on ? '#166534' : '#3d4356',
          }}>
            {screen.on ? '🔊' : '🔇'} {screen.label}
          </span>
        </div>
      ))}
      <p style={note}>מתעדכן לבד. מראה מה הדף מנגן, לא אם הטלוויזיה עצמה מושתקת.</p>
    </AdminCard>
  )
}

export default function Music() {
  const [config, setConfig]       = useState(DEFAULT_CONFIG)
  const [tracks, setTracks]       = useState([])
  const [loaded, setLoaded]       = useState(false)
  const [saved, setSaved]         = useState(false)
  const [uploading, setUploading] = useState('')
  const [error, setError]         = useState('')
  const fileRef = useRef()

  useEffect(() => {
    supabase.from('settings').select('key, value').in('key', ['music_config', 'music_tracks'])
      .then(({ data, error }) => {
        // never save over a list we failed to read
        if (error || !data) { setError('שגיאה בטעינה — רענן את הדף'); return }
        const map = Object.fromEntries(data.map(r => [r.key, r.value]))
        setConfig(parseConfig(map.music_config))
        setTracks(parseTracks(map.music_tracks))
        setLoaded(true)
      })
  }, [])

  async function store(key, value) {
    const { error } = await supabase.from('settings').upsert({ key, value: JSON.stringify(value) })
    if (error) { setError('שגיאה בשמירה: ' + error.message); return false }
    setError('')
    return true
  }

  async function saveConfig() {
    const next = { ...config, volume: Math.min(100, Math.max(0, Number(config.volume) || 0)) }
    for (const key of ['from', 'to', 'shabbatFrom', 'shabbatTo']) {
      if (!next[key]) next[key] = DEFAULT_CONFIG[key]
    }
    setConfig(next)
    if (await store('music_config', next)) {
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    }
  }

  async function saveTracks(list) {
    if (await store('music_tracks', list)) setTracks(list)
  }

  async function upload(files) {
    let list = tracks
    setError('')
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      setUploading(`מעלה ${i + 1} מתוך ${files.length}…`)
      const ext  = file.name.split('.').pop().toLowerCase()
      const id   = `${Date.now()}-${i}`
      const path = `${FOLDER}/${id}.${ext}`
      const { error } = await supabase.storage.from(BUCKET)
        .upload(path, file, { contentType: file.type || 'audio/mpeg', cacheControl: '31536000' })
      if (error) { setError(`העלאת "${file.name}" נכשלה: ${error.message}`); break }
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
      const added = [...list, { id, name: file.name.replace(/\.[^.]+$/, ''), url: data.publicUrl, path, active: true }]
      if (!(await store('music_tracks', added))) break
      list = added
      setTracks(list)
    }
    setUploading('')
  }

  function move(index, direction) {
    const to = index + direction
    if (to < 0 || to >= tracks.length) return
    const list = [...tracks]
    const [item] = list.splice(index, 1)
    list.splice(to, 0, item)
    saveTracks(list)
  }

  async function remove(track) {
    if (!confirm(`למחוק את "${track.name}"?`)) return
    await saveTracks(tracks.filter(t => t.id !== track.id))
    if (track.path) await supabase.storage.from(BUCKET).remove([track.path])
  }

  const set = (key, value) => setConfig(c => ({ ...c, [key]: value }))
  const time = key => (
    <input type="time" value={config[key]} onChange={e => set(key, e.target.value)}
      style={{ direction: 'ltr', textAlign: 'center' }} />
  )
  const two = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }
  const note = { margin: 0, fontSize: '0.9rem', color: '#8890a4' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

      {error && (
        <p style={{ margin: 0, color: '#c53030', fontSize: '0.9rem', background: '#fff5f5', borderRadius: '8px', padding: '0.6rem 0.9rem' }}>
          ⚠️ {error}
        </p>
      )}

      <Screens />

      <AdminCard title="מוזיקת רקע">
        <Field label="מוזיקה פעילה">
          <Toggle value={config.enabled} onChange={v => set('enabled', v)} />
        </Field>
        <Field label={`עוצמה: ${config.volume}`}>
          <input type="range" min={0} max={100} step={5} value={config.volume}
            onChange={e => set('volume', Number(e.target.value))} style={{ direction: 'ltr' }} />
        </Field>
        <div style={two}>
          <Field label="משעה">{time('from')}</Field>
          <Field label="עד שעה">{time('to')}</Field>
        </div>
        <Field label="שקט בשבת">
          <Toggle value={config.shabbatQuiet} onChange={v => set('shabbatQuiet', v)} />
        </Field>
        {config.shabbatQuiet && (
          <div style={two}>
            <Field label="שקט מיום שישי בשעה">{time('shabbatFrom')}</Field>
            <Field label="עד מוצ״ש בשעה">{time('shabbatTo')}</Field>
          </div>
        )}
        <p style={note}>כשמתנגן סרטון בגלריה, המוזיקה נעצרת.</p>
        <div>
          <Btn onClick={saveConfig} disabled={!loaded} primary>{saved ? '✓ נשמר' : 'שמור'}</Btn>
        </div>
      </AdminCard>

      <AdminCard title="קטעי מוזיקה">
        <p style={note}>קבצי MP3 שמותר לכם להשמיע, עדיף קטעים של 3–5 דקות. הם מתנגנים לפי הסדר וחוזרים להתחלה.</p>
        <input ref={fileRef} type="file" accept="audio/*,.mp3" multiple style={{ display: 'none' }}
          onChange={e => {
            const files = Array.from(e.target.files)
            e.target.value = ''
            if (files.length) upload(files)
          }} />
        <div>
          <Btn onClick={() => fileRef.current.click()} disabled={!loaded || !!uploading} primary>
            {uploading || 'העלאת קבצים'}
          </Btn>
        </div>
      </AdminCard>

      {loaded && tracks.length === 0 && <EmptyState>עוד לא הועלו קטעים</EmptyState>}

      {tracks.map((track, i) => (
        <AdminCard key={track.id} compact>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
            <span style={{ fontSize: '0.95rem', fontWeight: 600, color: '#1e2330', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
              {i + 1}. {track.name}
            </span>
            <Toggle value={track.active !== false}
              onChange={v => saveTracks(tracks.map(t => t.id === track.id ? { ...t, active: v } : t))} />
          </div>
          <audio controls preload="none" src={track.url} style={{ width: '100%' }} />
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <Btn onClick={() => move(i, -1)}>▲</Btn>
            <Btn onClick={() => move(i, +1)}>▼</Btn>
            <Btn onClick={() => remove(track)} danger>מחיקה</Btn>
          </div>
        </AdminCard>
      ))}
    </div>
  )
}
