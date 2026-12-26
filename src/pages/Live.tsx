import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Check, ChevronLeft, ChevronRight, Expand, Megaphone, MessageSquareText, Mic, Package, Play, Square, X,
} from 'lucide-react';
import { useData } from '../store';
import { patch, post } from '../api';
import { Empty, Field, Modal, Seg, SideTag, sideStyle, useConfirm } from '../ui';
import {
  canControlLive, canPropStatus, cx, elapsed, indexes, isAdmin, micChain, MIC_STATUS, nextMicStatus,
  MIC_DESK, nextPerformance, nextPropStatus, ownsSide, propStatusLabel, type Idx,
} from '../lib';
import type { AppState, Scene, SceneProp } from '../types';

type Tab = 'ahora' | 'siguiente' | 'utileria' | 'micros';

function useTick(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => set((x) => x + 1), ms);
    return () => window.clearInterval(t);
  }, [ms]);
}

/** Mantiene la pantalla encendida mientras la vista en vivo está abierta. */
function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    const req = async () => {
      try {
        lock = await (navigator as unknown as { wakeLock: { request: (t: string) => Promise<typeof lock> } }).wakeLock.request('screen');
      } catch { /* el navegador puede negarlo */ }
    };
    req();
    const onVis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, [enabled]);
}

export default function Live() {
  const { data, run, connected } = useData();
  const nav = useNavigate();
  const confirm = useConfirm();
  const ix = useMemo(() => indexes(data), [data]);
  const me = data.me;
  const live = data.live;
  const control = canControlLive(me);
  useTick();
  useWakeLock(live.active);

  const scenes = data.scenes;
  const curIndex = scenes.findIndex((s) => s.id === live.current_scene_id);
  const cur = curIndex >= 0 ? scenes[curIndex] : undefined;
  const nextScene = curIndex >= 0 ? scenes[curIndex + 1] : undefined;
  const isDone = cur ? live.completed.includes(cur.id) : false;

  // El encargado de micrófonos (ayudante con ese permiso) trabaja sobre todo con micros:
  // su vista en vivo abre en "Micros" y vuelve ahí en cada cambio de escena.
  const micFirst = me.role === 'usuario' && me.is_mic_manager;
  const homeTab: Tab = micFirst ? 'micros' : 'ahora';
  const [tab, setTab] = useState<Tab>(homeTab);
  const [sideFilter, setSideFilter] = useState<'todos' | 'mio'>(me.side_id ? 'mio' : 'todos');
  const [msgOpen, setMsgOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const busy = useRef(false);
  const stripRef = useRef<HTMLDivElement>(null);

  const act = useCallback(async (path: string, body?: unknown) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await run(() => post(path, body));
    } finally {
      busy.current = false;
    }
  }, [run]);

  const goNext = useCallback(() => nextScene && act('/live/next'), [act, nextScene]);
  const goPrev = useCallback(() => curIndex > 0 && act('/live/prev'), [act, curIndex]);
  const toggleDone = useCallback(() => cur && act('/live/complete', { scene_id: cur.id, done: !isDone }), [act, cur, isDone]);

  // Atajos de teclado para el operador en computadora.
  useEffect(() => {
    if (!control || !live.active) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [role=dialog]')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); goNext(); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); goPrev(); }
      if (e.key.toLowerCase() === 'c') toggleDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [control, live.active, goNext, goPrev, toggleDone]);

  // Mantiene visible la escena actual en la tira de escenas.
  useEffect(() => {
    stripRef.current?.querySelector('.strip-item.current')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [live.current_scene_id]);

  // Al cambiar de escena, vuelve a "Ahora" en celulares.
  useEffect(() => setTab(homeTab), [live.current_scene_id, homeTab]);

  const stop = async () => {
    const ok = await confirm({
      title: 'Terminar función',
      message: <p>Todas las pantallas saldrán del modo en vivo y la función quedará como finalizada.</p>,
      confirmText: 'Terminar función',
      danger: true,
    });
    if (ok && (await run(() => post('/live/stop'), 'Función terminada'))) nav('/');
  };

  const sendMsg = async (text: string) => {
    if (await run(() => post('/live/message', { text }))) {
      setMsgOpen(false);
      setMsg('');
    }
  };

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const perf = live.performance_id ? ix.perf.get(live.performance_id) : undefined;

  if (!live.active) return <LiveIdle data={data} control={control} />;

  const filterSide = (sp: SceneProp) => sideFilter === 'todos' || !me.side_id || sp.side_id === me.side_id;
  const curProps = cur ? data.scene_props.filter((sp) => sp.scene_id === cur.id) : [];
  const nextProps = nextScene ? data.scene_props.filter((sp) => sp.scene_id === nextScene.id) : [];
  const curMics = cur ? data.mic_assignments.filter((m) => m.scene_id === cur.id) : [];
  const sceneOver = cur?.duration_min && live.scene_started_at
    ? Date.now() - new Date(live.scene_started_at).getTime() > cur.duration_min * 60000
    : false;

  return (
    <div className="live">
      <header className="live-top">
        <Link to="/" className="live-exit" aria-label="Salir de la vista en vivo"><ArrowLeft size={22} /></Link>
        <div className="live-title">
          <strong>{perf?.title ?? data.settings.play_title}</strong>
          <span>Escena {curIndex + 1} de {scenes.length}</span>
        </div>
        <div className="live-clocks">
          <span className="live-clock" title="Tiempo total de la función">{live.started_at ? elapsed(live.started_at) : '—'}</span>
          {live.scene_started_at && (
            <span className={cx('live-clock scene', sceneOver && 'over')} title="Tiempo en esta escena">
              {elapsed(live.scene_started_at)}{cur?.duration_min ? ` / ${cur.duration_min}:00` : ''}
            </span>
          )}
        </div>
        <span className={cx('conn', connected ? 'on' : 'off')} title={connected ? 'En tiempo real' : 'Reconectando…'} />
        <div className="live-tools">
          <button className="icon-btn" onClick={fullscreen} aria-label="Pantalla completa"><Expand size={20} /></button>
          {control && <button className="icon-btn" onClick={() => { setMsg(live.message); setMsgOpen(true); }} aria-label="Enviar aviso"><Megaphone size={20} /></button>}
          {control && <button className="icon-btn danger" onClick={stop} aria-label="Terminar función"><Square size={18} fill="currentColor" /></button>}
        </div>
      </header>

      {live.message && (
        <div className="live-msg" role="alert">
          <MessageSquareText size={22} />
          <span>{live.message}</span>
          {control && <button className="icon-btn" onClick={() => sendMsg('')} aria-label="Quitar aviso"><X size={20} /></button>}
        </div>
      )}

      <div className="strip" ref={stripRef} aria-label="Escenas en orden">
        {scenes.map((s, i) => {
          const done = live.completed.includes(s.id);
          const current = s.id === live.current_scene_id;
          return (
            <button
              key={s.id}
              className={cx('strip-item', current && 'current', done && 'done')}
              onClick={() => control && !current && act('/live/goto', { scene_id: s.id })}
              disabled={!control}
              aria-current={current ? 'step' : undefined}
              title={`Escena ${s.number}: ${s.name}`}
            >
              {done ? <Check size={16} strokeWidth={3} /> : s.number || i + 1}
            </button>
          );
        })}
      </div>

      <div className="live-tabs">
        <Seg<Tab> label="Vista" value={tab} onChange={setTab} options={micFirst ? [
          { value: 'micros', label: 'Micros' },
          { value: 'ahora', label: 'Escena' },
          { value: 'siguiente', label: 'Siguiente' },
        ] : [
          { value: 'ahora', label: 'Ahora' },
          { value: 'siguiente', label: 'Siguiente' },
          { value: 'utileria', label: 'Utilería' },
          ...(curMics.length ? [{ value: 'micros' as Tab, label: 'Micros' }] : []),
        ]} />
      </div>

      <div className={cx('live-body', `show-${tab}`)}>
        <section className="live-now" aria-label="Escena actual">
          {cur ? (
            <>
              <div className="scene-hero">
                {cur.part_id && <span className="scene-part">{ix.part.get(cur.part_id)?.name}</span>}
                <div className="scene-num-row">
                  <span className="scene-num">{cur.number}</span>
                  <h1 className="scene-name">{cur.name}</h1>
                  {isDone && <span className="scene-done"><Check size={18} strokeWidth={3} /> Completada</span>}
                </div>
                {cur.description && <p className="scene-desc">{cur.description}</p>}
              </div>

              {cur.special_notes && (
                <div className="special">
                  <span className="special-label">Indicaciones especiales</span>
                  <p>{cur.special_notes}</p>
                </div>
              )}

              <div className="live-section-head">
                <h2><Package size={20} /> Elementos en escena</h2>
                {me.side_id && (
                  <Seg label="Filtrar por lado" value={sideFilter} onChange={setSideFilter}
                    options={[{ value: 'mio', label: 'Mi lado' }, { value: 'todos', label: 'Todos' }]} />
                )}
              </div>
              <PropList items={curProps.filter(filterSide)} ix={ix} data={data} emptyText={curProps.length ? 'Tu lado no mete elementos en esta escena.' : 'Esta escena no lleva elementos.'} />

              <Script data={data} scene={cur} />
            </>
          ) : (
            <Empty title="No hay escena seleccionada" />
          )}
        </section>

        <aside className={cx('live-side', micFirst && 'mic-first')}>
          {micFirst && cur && (
            <section className="live-mics" aria-label="Entregas de micrófonos">
              <MicDuties data={data} scene={cur} next={nextScene} />
            </section>
          )}
          <section className="live-next" aria-label="Siguiente escena">
            <span className="next-label">Siguiente</span>
            {nextScene ? (
              <>
                <h2 className="next-name"><span>{nextScene.number}</span> {nextScene.name}</h2>
                {nextScene.special_notes && <p className="next-special">{nextScene.special_notes}</p>}
                <h3 className="next-sub">Preparar para entrar</h3>
                <PropList items={nextProps.filter(filterSide)} ix={ix} data={data} compact emptyText="Nada que preparar." />
              </>
            ) : (
              <p className="next-end">Esta es la última escena.</p>
            )}
          </section>

          <section className="live-props" aria-label="Indicaciones de utilería">
            <h2 className="next-sub">Indicaciones de utilería</h2>
            <PropGuide items={[...curProps, ...nextProps].filter(filterSide)} ix={ix} data={data} />
          </section>

          {!micFirst && curMics.length > 0 && (
            <section className="live-mics" aria-label="Micrófonos de la escena">
              <h2 className="next-sub"><Mic size={18} /> Micrófonos en esta escena</h2>
              <MicList data={data} sceneId={cur!.id} />
            </section>
          )}
        </aside>
      </div>

      {control ? (
        <nav className="live-controls" aria-label="Controles de la función">
          <button className="lc-btn" onClick={goPrev} disabled={curIndex <= 0}>
            <ChevronLeft size={30} /><span>Anterior</span>
          </button>
          <button className={cx('lc-btn done', isDone && 'on')} onClick={toggleDone} aria-pressed={isDone}>
            <Check size={28} strokeWidth={3} /><span>{isDone ? 'Completada' : 'Completar'}</span>
          </button>
          <button className="lc-btn next" onClick={goNext} disabled={!nextScene}>
            <span>Siguiente</span><ChevronRight size={30} />
          </button>
        </nav>
      ) : (
        <div className="live-follow">Sigues la función en tiempo real. La escena cambia sola.</div>
      )}

      <Modal open={msgOpen} title="Aviso para todas las pantallas" onClose={() => setMsgOpen(false)}
        footer={<>
          {live.message && <button className="btn ghost" onClick={() => sendMsg('')}>Quitar aviso</button>}
          <button className="btn primary" onClick={() => sendMsg(msg)} disabled={!msg.trim()}>Enviar aviso</button>
        </>}>
        <div className="form-grid one">
          <Field label="Texto del aviso" hint="Máximo 140 caracteres. Aparece arriba en todas las pantallas en vivo.">
            <input maxLength={140} value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && msg.trim() && sendMsg(msg)} />
          </Field>
          <div className="quick-msgs">
            {['Atentos: cambio rápido', 'Pausa: esperen indicación', 'Telón en 1 minuto', 'Intermedio de 15 minutos'].map((q) => (
              <button key={q} className="chip" onClick={() => setMsg(q)}>{q}</button>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}

function LiveIdle({ data, control }: { data: AppState; control: boolean }) {
  const { run } = useData();
  const nav = useNavigate();
  const next = nextPerformance(data.performances);
  return (
    <div className="live live-idle">
      <header className="live-top">
        <Link to="/" className="live-exit" aria-label="Volver al inicio"><ArrowLeft size={22} /></Link>
        <div className="live-title"><strong>{data.settings.play_title}</strong><span>Vista en vivo</span></div>
      </header>
      <div className="idle-body">
        <span className="idle-light" aria-hidden />
        <h1>El teatro no está en curso</h1>
        <p>{control ? 'Cuando lo inicies, todas las pantallas conectadas pasarán a la primera escena.' : 'Esta pantalla cambiará sola cuando empiece la función.'}</p>
        {control && (
          <button className="go-btn" onClick={async () => {
            if (await run(() => post('/live/start', { performance_id: next?.id ?? null }), 'Teatro iniciado')) nav('/en-vivo');
          }}>
            <Play size={28} fill="currentColor" /><span>Iniciar teatro</span>
            {next && <small>{next.title}</small>}
          </button>
        )}
      </div>
    </div>
  );
}

function PropList({ items, ix, data, compact, emptyText }: { items: SceneProp[]; ix: Idx; data: AppState; compact?: boolean; emptyText: string }) {
  const { run } = useData();
  const me = data.me;
  if (!items.length) return <p className="live-empty">{emptyText}</p>;
  return (
    <ul className={cx('lp-list', compact && 'compact')}>
      {items.map((sp) => {
        const prop = ix.prop.get(sp.prop_id);
        const side = sp.side_id ? ix.side.get(sp.side_id) : null;
        const who = sp.responsible_id ? ix.user.get(sp.responsible_id) : null;
        const mine = sp.responsible_id === me.id;
        const editable = canPropStatus(me, sp);
        return (
          <li key={sp.id} className={cx('lp', `st-${sp.status}`, mine && 'mine')} style={sideStyle(side)}>
            <div className="lp-main">
              <div className="lp-name">
                <strong>{prop?.name}</strong>
                <span className="lp-qty">×{sp.quantity}</span>
              </div>
              <div className="lp-meta">
                <SideTag side={side} />
                <span className="lp-who">{who ? who.name : 'Sin responsable'}{mine ? ' (tú)' : ''}</span>
              </div>
              {!compact && (
                <dl className="lp-cues">
                  <div><dt>Entra</dt><dd>{sp.enter_cue || '—'}</dd></div>
                  <div><dt>Sale</dt><dd>{sp.exit_cue || '—'}</dd></div>
                </dl>
              )}
              {compact && sp.enter_cue && <p className="lp-cue-inline">Entra: {sp.enter_cue}</p>}
              {!compact && sp.instructions && <p className="lp-instr">{sp.instructions}</p>}
            </div>
            <button
              className={cx('lp-status', `st-${sp.status}`)}
              disabled={!editable}
              onClick={() => run(() => patch(`/scene-props/${sp.id}/status`, { status: nextPropStatus(sp.status) }))}
              aria-label={`Estado: ${propStatusLabel(sp.status)}. Tocar para cambiar.`}
            >
              {propStatusLabel(sp.status)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function PropGuide({ items, ix, data }: { items: SceneProp[]; ix: Idx; data: AppState }) {
  if (!items.length) return <p className="live-empty">Sin indicaciones para esta escena ni la siguiente.</p>;
  return (
    <ul className="guide">
      {items.map((sp) => {
        const prop = ix.prop.get(sp.prop_id);
        const sc = ix.scene.get(sp.scene_id);
        return (
          <li key={sp.id} style={sideStyle(ix.side.get(sp.side_id ?? 0))}>
            <div className="guide-head">
              <strong>{prop?.name}</strong>
              <span className="muted">Esc. {sc?.number}{sp.scene_id !== data.live.current_scene_id ? ' (siguiente)' : ''}</span>
            </div>
            {prop?.location && <p><b>Dónde está:</b> {prop.location}</p>}
            {sp.instructions && <p>{sp.instructions}</p>}
            {prop?.description && <p className="muted">{prop.description}</p>}
            {!sp.instructions && !prop?.location && <p className="muted">Sin indicaciones.</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** Vista del encargado de micrófonos: a quién darle micro y a quién recogérselo. */
function MicDuties({ data, scene, next }: { data: AppState; scene: Scene; next?: Scene }) {
  const { run } = useData();
  const ix = indexes(data);
  const chain = micChain(data);
  const of = (sc: Scene) => data.mic_assignments.filter((m) => m.scene_id === sc.id);
  const give = (sc: Scene) => of(sc).filter((m) => chain.get(m.id)?.from === MIC_DESK);
  const take = (sc: Scene) => of(sc).filter((m) => chain.get(m.id)?.to === MIC_DESK);
  const row = (m: (typeof data.mic_assignments)[number], verb: 'Dar a' | 'Recoger de') => (
    <li key={`${verb}-${m.id}`} style={sideStyle(ix.side.get(m.side_id ?? 0))}>
      <span className="lm-code">{ix.mic.get(m.mic_id)?.code}</span>
      <div className="lm-text">
        <span>{verb}</span>
        <strong>{ix.actor.get(m.actor_id)?.name}</strong>
      </div>
      <button className={cx('pill', `mic-${m.status}`)}
        onClick={() => run(() => patch(`/mic-assignments/${m.id}/status`, { status: nextMicStatus(m.status) }))}>
        {MIC_STATUS[m.status]}
      </button>
    </li>
  );
  const nowGive = give(scene);
  const nowTake = take(scene);
  const nextGive = next ? give(next) : [];
  return (
    <div className="mic-duties">
      <h2 className="next-sub"><Mic size={18} /> Entregar en esta escena</h2>
      {nowGive.length ? <ul className="lm-list">{nowGive.map((m) => row(m, 'Dar a'))}</ul> : <p className="muted">Nadie recibe micro tuyo en esta escena.</p>}
      {nowTake.length > 0 && (
        <>
          <h2 className="next-sub">Recoger al terminar la escena</h2>
          <ul className="lm-list">{nowTake.map((m) => row(m, 'Recoger de'))}</ul>
        </>
      )}
      {next && (
        <>
          <h2 className="next-sub">Preparar para la escena {next.number}</h2>
          {nextGive.length ? <ul className="lm-list">{nextGive.map((m) => row(m, 'Dar a'))}</ul> : <p className="muted">Sin entregas en la siguiente escena.</p>}
        </>
      )}
    </div>
  );
}

function MicList({ data, sceneId }: { data: AppState; sceneId: number }) {
  const { run } = useData();
  const ix = indexes(data);
  const chain = micChain(data);
  const me = data.me;
  return (
    <ul className="lm-list">
      {data.mic_assignments.filter((m) => m.scene_id === sceneId).map((m) => {
        const c = chain.get(m.id)!;
        const can = isAdmin(me) || me.is_mic_manager || ownsSide(me, m.side_id);
        return (
          <li key={m.id} style={sideStyle(ix.side.get(m.side_id ?? 0))}>
            <span className="lm-code">{ix.mic.get(m.mic_id)?.code}</span>
            <div className="lm-text">
              <strong>{ix.actor.get(m.actor_id)?.name}</strong>
              <span>Recibe de {c.from}, entrega a {c.to}</span>
            </div>
            <button className={cx('pill', `mic-${m.status}`)} disabled={!can}
              onClick={() => run(() => patch(`/mic-assignments/${m.id}/status`, { status: nextMicStatus(m.status) }))}>
              {MIC_STATUS[m.status]}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Script({ data, scene }: { data: AppState; scene: Scene }) {
  const lines = data.script_lines.filter((l) => l.scene_id === scene.id);
  const [open, setOpen] = useState(true);
  return (
    <section className="script">
      <button className="script-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <h2>Guion</h2>
        <span className="muted">{lines.length ? `${lines.length} líneas` : 'Vacío'}</span>
      </button>
      {open && (lines.length ? (
        <ol className="script-lines">
          {lines.map((l) => (
            <li key={l.id} className={cx('sl', l.kind)}>
              {l.kind === 'dialogo' && l.character && <span className="sl-char">{l.character}</span>}
              <span className="sl-text">{l.text}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="live-empty">El guion de esta escena aún está vacío. Se puede añadir en Administración › Escenas.</p>
      ))}
    </section>
  );
}
