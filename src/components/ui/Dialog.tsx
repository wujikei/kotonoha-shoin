import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Dialog({ title, children, close, className = '', tools }: {
  title: string; children: ReactNode; close: () => void; className?: string; tools?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    const search = node.querySelector<HTMLInputElement>('input[type=search]');
    if (search && !search.value) search.focus();
    return () => node.close();
  }, []);
  return <dialog ref={ref} className={'paper-dialog ' + className} aria-label={title}
    onCancel={close} onClick={e => { if (e.target === ref.current) close(); }}>
    <div>
      <header className="dialog-head"><h2>{title}</h2>{tools}
        <button className="icon-button" aria-label="关闭" onClick={close}><X /></button>
      </header>
      {children}
    </div>
  </dialog>;
}
