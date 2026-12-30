import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowLeftRight, CircleAlert, Inbox, LoaderCircle, X } from 'lucide-react';
import { initials } from './model';
import type { Profile } from './types/database';

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <ArrowLeftRight size={20} strokeWidth={2.4} />
      </span>
      <div>
        <strong>
          Skill<span>Swap</span>
        </strong>
        <small>Learn. Exchange. Grow.</small>
      </div>
    </div>
  );
}

export function Avatar({ person, size = 36 }: { person?: Partial<Profile>; size?: number }) {
  return (
    <span className={'avatar ' + (person?.id || '')} style={{ width: size, height: size }}>
      {person?.avatar_url ? (
        <img
          src={person.avatar_url}
          alt={person.full_name || ''}
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      ) : null}
      <span>{initials(person?.full_name || 'S')}</span>
    </span>
  );
}

export function Loading({ label = 'Loading workspace…' }: { label?: string }) {
  return (
    <div className="state">
      <LoaderCircle size={24} className="spin" />
      <p>{label}</p>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'grid', gap: 8 }}>
          <div className="skeleton-pulse" style={{ width: 180, height: 28 }} />
          <div className="skeleton-pulse" style={{ width: 280, height: 16 }} />
        </div>
        <div className="skeleton-pulse" style={{ width: 160, height: 34 }} />
      </div>
      <div className="skeleton-pulse" style={{ height: 168, borderRadius: 16 }} />
      <div className="stats-grid">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="panel stat" style={{ display: 'grid', gap: 10 }}>
            <div className="skeleton-pulse" style={{ width: 110, height: 18 }} />
            <div className="skeleton-pulse" style={{ width: 72, height: 30 }} />
            <div className="skeleton-pulse" style={{ width: 140, height: 14 }} />
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <div className="skeleton-pulse" style={{ height: 300, borderRadius: 14 }} />
        <div className="skeleton-pulse" style={{ height: 300, borderRadius: 14 }} />
      </div>
    </div>
  );
}

export function Empty({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return (
    <div className="state empty">
      <Inbox size={26} />
      <strong>{title}</strong>
      {detail && <p>{detail}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div role="alert" className="error-state">
      <CircleAlert size={18} />
      <span>{error}</span>
      {retry && (
        <button className="text-btn" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Heading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </header>
  );
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
        }
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button className="icon-btn" aria-label="Close dialog" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Pill({ children, tone = 'mint' }: { children: ReactNode; tone?: string }) {
  return <span className={'pill ' + tone}>{children}</span>;
}
